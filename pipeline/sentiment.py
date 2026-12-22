"""Sentiment delle recensioni: logica del notebook sentiment_colab.ipynb, invariata,
resa importabile dalla pipeline.

Cosa cambia rispetto al notebook:
  - niente lettura del CSV e niente file di output: il task analyze_sentiment (tasks.py) passa i
    testi delle recensioni e scrive i risultati nel database, prima del salvataggio;
  - i modelli si caricano solo se ci sono testi non ancora presenti nella cache (rilanci veloci);
  - la cache è la stessa del notebook (cache_analisi.json, stessa impronta): se copi in
    SENTIMENT_DIR la cache già calcolata dal notebook, quei testi non vengono rianalizzati.

Regole, parole chiave, soglie e modelli sono quelli del notebook `ai/Sentiment_v1/sentiment_colab.ipynb`:
per cambiarli si modifica qui E nel notebook, altrimenti l'impronta della cache diverge e i testi
vengono rianalizzati (mai risultati vecchi: l'impronta se ne accorge da sola).
"""
import hashlib
import json
import os
import re
from pathlib import Path

import torch  # pyright: ignore[reportMissingImports]  (dipendenza opzionale: tasks.py importa sentiment in try/except)
from transformers import pipeline  # pyright: ignore[reportMissingImports]
from transformers.utils import logging as hf_logging  # pyright: ignore[reportMissingImports]

from config import SENTIMENT_DIR, SENTIMENT_MODEL_FT

# Categorie: nome breve (finisce nei risultati) -> descrizione data al modello zero-shot.
# Le descrizioni sono in inglese: il modello zero-shot le capisce meglio anche su recensioni
# in italiano (sul set di verifica F1 categorie 81% contro 64% con descrizioni in italiano).
# "esperienza complessiva" non è qui: i giudizi generali li riconoscono le regole (cella Modelli).
CATEGORIE = {
    "camera": "the room size, furniture, light and view",
    "comfort camera": "the bed, the mattress, the room temperature, the air conditioning, the bathroom or the shower",
    "pulizia": "cleanliness, dirt, dust, towels or sheets",
    "personale e servizio": "the hotel staff and how helpful or friendly they were",
    "check-in e reception": "check-in, check-out, arrival times or the reception desk",
    "colazione e ristorante": "food, breakfast, coffee, dinner or the restaurant",
    "posizione": "the hotel location, distance from the centre, transport or parking",
    "prezzo": "the price, extra costs or value for money",
    "rumore": "noise",
    "wi-fi e internet": "the Wi-Fi or the internet connection",
    "piscina e relax": "the swimming pool, the spa or the beach",
    "prenotazione e cancellazione": "the booking, a cancellation or a refund",
}
CATEGORIA_ALTRO = "altro"  # pezzi che non trovano una categoria abbastanza sicura
IPOTESI = "This text is about {}."

# Le categorie vengono confrontate tra loro (i punteggi di un pezzo sommano a 1):
#   SOGLIA_CATEGORIA -> punteggio minimo della prima categoria, sotto -> "altro"
#   DELTA_SECONDA    -> si aggiunge la seconda categoria se è indietro di al massimo tanto
SOGLIA_CATEGORIA = 0.2
DELTA_SECONDA = 0.05
# Sentiment dei pezzi: se cardiffnlp dice "neutro" ma positivo o negativo arriva almeno a
# SOGLIA_POLARE, il pezzo prende quel sentiment (lamentele e pregi scritti come fatti,
# es. "Il Wi-Fi c'è solo nella hall"). Tarata sul set di verifica.
SOGLIA_POLARE = 0.30

MODELLO_SENTIMENT = "cardiffnlp/twitter-xlm-roberta-base-sentiment"
# Recensioni lunghe (più di SOGLIA_LUNGO caratteri): il sentiment complessivo viene da nlptown sul testo
# intero, perché dividendole in pezzi diventano quasi tutte "misto". Soglia scelta su campione 1+2 e online 1+2.
MODELLO_LUNGHI = "nlptown/bert-base-multilingual-uncased-sentiment"
SOGLIA_LUNGO = 175
# Modello addestrato (xlm-roberta-base, circa 1 GB): decide il sentiment complessivo positivo/neutro/negativo
# e dà le probabilità per il voto. Versione v6: parte dalla v3 e aggiunge recensioni italiane e recensioni online
# con voto; sui set di verifica interni è circa un punto sopra la v3.
# Da config.py (default FedeBerta/Sentiment_Model_v6, si scarica da Hugging Face; oppure una cartella locale).
# Se il modello non si carica il sentiment complessivo torna a regole + nlptown e il voto resta vuoto.
MODELLO_FT = SENTIMENT_MODEL_FT
MODELLO_ZERO_SHOT = "MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7"
MAPPA = {"positive": "positivo", "negative": "negativo", "neutral": "neutro"}

# Voto di positività da 1 a 10 (solo calcolato nei risultati: il contratto del database non ha una colonna voto):
#   voto = 1 + 9 * (P(positivo) + 0.5 * P(neutro)), con le probabilità del modello addestrato,
#   ammorbidite con VOTO_TEMPERATURA (come nel notebook, cella Config).
VOTO_TEMPERATURA = 2.3


DEVICE = 0 if torch.cuda.is_available() else -1

# Modelli Hugging Face: cardiffnlp (sentiment) + mDeBERTa (zero-shot sulle CATEGORIE).
# Ogni recensione viene divisa in pezzi (frasi e parti di frase). Per ogni pezzo:
#   - sentiment con cardiffnlp
#   - categorie: prima le parole chiave (PAROLE_CATEGORIE, poi camera, poi i giudizi generali
#     -> "esperienza complessiva"); se nessuna parola compare decide lo zero-shot (softmax tra
#     le categorie, al massimo due se quasi pari), sotto SOGLIA_RISERVA -> "altro"
# Prima del modello valgono alcune regole: voto esplicito (x/10, stelle, "10 e lode"),
# frasi di giudizio iniziali ("Mai più", "Torneremo sicuramente", ...) e cancellazioni
# senza giudizio ("motivi personali") che sono neutre.
# Dopo il modello il sentiment dei pezzi viene corretto (sentiment_pezzo): neutro con
# positivo/negativo vicino -> polare, giudizi tiepidi -> neutro, sarcasmo e "purtroppo" -> negativo.
# Le frasi distinte di TUTTE le recensioni passano nei modelli una sola volta, a blocchi.
# Risultato per ogni testo:
#   {"sentiment", "score", "metodo", "sentiment_frasi", "sentiment_testo",
#    "motivi": [{"categoria", "sentiment", "score_categoria", "citazione"}]}
hf_logging.set_verbosity_error()  # niente avvisi a schermo

BATCH = 64 if torch.cuda.is_available() else 16  # frasi per blocco
BLOCCO_STAMPA = 2000  # ogni quante frasi stampare l'avanzamento

# ---------------------------- regole prima del modello ----------------------------
CONNETTIVI = r"\b(?:però|tuttavia|purtroppo|anche se|ma|but|however|although)\b"
# voto: 7/10, 7 su 10, 7 out of 10, 4 stelle, 1 stella, 2 stars, 10 e lode
VOTO = re.compile(r"\b(\d{1,2})\s*(?:/|su|out of)\s*10\b|\b([1-5])\s*(?:stars?|stell[ae])\b|\b10 e lode\b", re.I)
# "Hotel 4 stelle", "un albergo a 3 stelle", "4 stelle superior": sono la categoria dell'hotel, non un voto
STELLE_PRIMA = re.compile(r"(?:\bhotel|\balbergo|\bstruttura|\bresort|\bcategoria|\bcategory|\bun|\buna)"
                          r"(?:\s+(?:a|di|da))?\s*$", re.I)
STELLE_DOPO = re.compile(r"^\s*(?:hotel|albergo|resort|struttura|superior|lusso|luxury)\b", re.I)
GIUDIZI = {  # frasi di giudizio generale: decidono il sentiment se aprono la recensione
    "positivo": r"soggiorno fantastico|fantastic stay|che bella scoperta|what a find|esperienza davvero positiva"
                r"|really enjoyed it|torneremo sicuramente|will definitely come back",
    "negativo": r"mai più|never again|esperienza da dimenticare|awful experience|molto deludente"
                r"|very disappointing|non lo consiglio|would not recommend",
    "neutro": r"così così|niente di eccezionale|nothing special|soggiorno nella media|average stay|it was okay",
}
# cancellazioni senza un giudizio sull'hotel: neutre
CANCELLAZIONE_NEUTRA = re.compile(r"motivi personali|personal reasons|hope to visit another time"
                                  r"|spero di tornare|prenotazione disdetta|cancelled the trip", re.I)
CATEGORIA_GIUDIZIO = "esperienza complessiva"
CATEGORIA_CANCELLAZIONE = "prenotazione e cancellazione"

# ------------------- correzioni al sentiment dei pezzi (dopo il modello) -------------------
# Sul set di verifica (100 recensioni) il sentiment complessivo passa da 85% a 90%.
TIEPIDI = re.compile(r"fine for a short stay|basic room|\baverage\b|nella media|un po' di fretta"
                     r"|niente di più|polite but distant|sufficiente", re.I)  # sempre neutri
SARCASMO = re.compile(r"great if you (?:like|enjoy)|ottim[oa] se ti piace", re.I)  # sempre negativi
AVVERSATIVO = re.compile(r"^\s*(?:purtroppo|unfortunately|however|peccato)\b", re.I)  # neutro -> negativo
# pezzi che lo zero-shot mette nella categoria sbagliata: categoria data a mano
CATEGORIE_MANO = [
    (re.compile(r"rapporto qualità-prezzo|value for money", re.I), "prezzo"),
    (re.compile(r"room was not ready|camera non era pronta", re.I), "check-in e reception"),
]

# parole che decidono la categoria di un pezzo prima dello zero-shot (italiano, inglese, un po' di tedesco,
# spagnolo e francese). Un pezzo prende TUTTE le categorie le cui parole compaiono.
PAROLE_CATEGORIE = {
    "comfort camera": r"(?<!ho )(?<!aver )(?<!avere )(?<!abbiamo )(?<!avevo )(?<!avevamo )(?<!avendo )(?<!hanno )lett[oi]\b|\bbeds?\b|materass|mattress|cuscin|pillow|doccia|shower|bagno|bathroom|vasca|bathtub"
                      r"|aria condizionata|air[- ]?con|\ba/?c\b|climatizz|riscaldament|heating|termosifon|radiator"
                      r"|acqua calda|hot water|temperatur|^(?!.*\b(?:caffè|cibo|piatt[oi]|cappuccino|colazione|cena|pranzo|pasta|pizza|zuppa|minestra|tè|bevand\w*)\b).*?\bfredd[oa]\b|freezing|^(?!.*\b(?:breakfast|food|coffee|tea|eggs|dish|dishes|drinks?|beer|buffet|soup|meal|pizza)\b).*?\bcold\b|caldo\b|(?<!accoglienza )calda\b|too hot|\bwarm\b(?! (?:welcome|greeting|smile|staff|people|hospitality|atmosphere|reception|and friendly))"
                      r"|comod[oaie]\b(?! (?:per|da|alla|al|a)\b)|comfortable|uncomfortable|scomod|cosy|cozy|dormit|\bslept\b|\bsleep\b|bett\b|matratze"
                      r"|dusche|kalt|cama\b|colchón|ducha|\blit\b|douche",
    "pulizia": r"pulit|pulizi|sporc|\bclean|dirt|spotless|polvere|\bdust|macchi[ae]|stain|capell|\bhairs?\b|asciugaman|towel"
               r"|lenzuol|\bsheets?\b|briciol|crumb|lind[oa]|igien|hygien|\bmuff[ae]|\bmou?ldy?\b|scarafagg|cockroach|cimic|bed ?bugs?|insett"
               r"|sauber|schmutz|limpi|sucio|propre",
    "personale e servizio": r"personale|\bstaff|\bteam\b|receptionist|concierge|manager|direttor|gestor|proprietar|\bowners?\b"
                            r"|\bhosts?\b|camerier|waiter|waitress|addett|dipendent|gentil|cortes|cordial|maleducat|\brude\b"
                            r"|friendly|helpful|welcoming|polite|\bpersonal\b(?! (?:reasons?|use|items?|belongings|data|information|details))|freundlich|hilfsbereit|amable|simpatic"
                            r"|\bservizio\b(?<!fuori servizio)|\bservice\b(?<!out of service)|accoglienza",
    "check-in e reception": r"check(?:ed)?[- ]?in|check(?:ed)?[- ]?out|\breception\b|front desk|\bkeys?\b|chiav[ei]|key ?card|registrazion",
    "colazione e ristorante": r"colazion|breakfast|buffet|cornett|croissant|brioche|caff[eè]|coffee|cappuccin|\bcena\b|dinner"
                              r"|pranzo|lunch|ristorant|restaurant|\bcibo\b|\bfood\b|piatt[oi]|\bdish|\bmeals?\b|\bpast[oi]\b"
                              r"|\bbar\b|frühstück|desayuno|déjeuner|\bmenu\b|\bvin[oi]\b|\bwine\b|bevand|drinks?\b",
    "posizione": r"posizion|location|located|\bcentr[oe]\b|\bcenter\b|stazione|station|\bmetro\b|\bbus\b|fermata|\btram\b|taxi"
                 r"|parcheggi|parking|a piedi|\bwalk(?!-in)|distan|vicin|\bnear(?:by)?\b|close to|lontan|far from|piste|aeroporto|airport"
                 r"|\bzona\b|quartiere|neighbou?rhood|trasport|transport|\blage\b|ubicación|emplacement|\bspiaggia\b|\bbeach\b",
    "prezzo": r"\bprezz|\bprices?\b|pric(?:ey|ed)|\bcost[oi]?\b|\bcosts?\b|\bcar[oai]\b|carissim|expensive|cheap|economic|€|\beur(?:o|os)?\b|soldi"
              r"|money|\bvalue for|(?:good|great|poor|bad|excellent|fair|decent|terrible|best|reasonable|real) value|\bvalue\b(?=\s*[.,;!]|\s*$)|qualità[- ]prezzo|tass[ae]\b|\btax(?:es)?\b|\bfees?\b|\bextra (?:charges?|costs?|fees?)\b|cost[oi] extra|\bun extra\b|pa(?:y|id|ying) (?:an )?extra|supplement|pagat|\bpaid\b(?! attention)|\bpay\b(?! attention)"
              r"|\bbill\b|addebit|tariff|\bcostat[oai]\b|\bcostava\b|(?:che|non|ci|mi|vi|ti) costa\b|costa (?:poco|tanto|troppo|caro|molto)\b|\bpaga\b|\bpagare\b|(?<!in )\bcharg(?:e[ds]?|ing)\b|surcharge|teuer|preis|precio|\bprix\b|worth",
    "rumore": r"rumor|noise|noisy|quiet|silenzi|insonoriz|soundproof|lärm|\blaut|ruido|bruit|traffic|loud music|music (?:until|till|all night|late)|musica (?:alta|a tutto volume|fino a|ad alto volume)|kept us (?:up|awake)|tenut[oi] svegli|\bparty\b|\bfest[ae]\b"
              r"|pareti (?:molto |troppo )?sottil\w*|sottilissim\w*|thin walls|walls were thin|lavori in corso|construction|russa|snor",
    "wi-fi e internet": r"wi-?fi|internet|connession|connection|\brete\b|network|video ?call|videochiam|streaming|wlan",
    "piscina e relax": r"piscin|\bpools?\b|\bspa\b|sauna|idromassagg|jacuzzi|hot tub|massagg|massage|wellness|benessere|palestra"
                       r"|\bgym\b|lettin|sunbed|lounger|ombrellon|parasol",
    "prenotazione e cancellazione": r"prenota(?!\w*\s(?:(?:us|for|per|a|al|la|il|un|una|the|an?)\s)*(?:cena|pranzo|ristorante|tavol[oi]|escursion\w*|tour|massagg\w*|trattament\w*|spa|tables?|restaurant|dinner|lunch|excursions?|massages?|treatments?)\b)|booking|\bbooked\b(?!\w*\s(?:(?:us|for|per|a|al|la|il|un|una|the|an?)\s)*(?:cena|pranzo|ristorante|tavol[oi]|escursion\w*|tour|massagg\w*|trattament\w*|spa|tables?|restaurant|dinner|lunch|excursions?|massages?|treatments?)\b)|reservation(?!\w*\s(?:(?:us|for|per|a|al|la|il|un|una|the|an?)\s)*(?:cena|pranzo|ristorante|tavol[oi]|escursion\w*|tour|massagg\w*|trattament\w*|spa|tables?|restaurant|dinner|lunch|excursions?|massages?|treatments?)\b)|cancellaz|cancellat|cancellare|\bcancel(?:l?ed|lation|ling)?\b|disdett|disdir|rimbors|refund"
                                    r"|penal[ei]\b|caparra|\bdeposit\b|overbook",
}
# parole della categoria "camera": contano solo se nessuna delle categorie sopra compare
PAROLE_CAMERA = (r"\bcamer[ae]\b|stanz[ae]\b|\brooms?\b|\bsuite\b|zimmer|habitación|chambre|\bvista\b|\bview\b|balcon|terrazz"
                 r"|arred|furniture|mobili|spazios|spacious|\bspace\b|finestr|window|armadio|wardrobe|wallpaper|moquette|carpet")
# parole dei giudizi generali: se nessuna categoria compare, il pezzo è "esperienza complessiva"
PAROLE_GIUDIZIO = (r"soggiorn|\bstay(?:ed)?\b|esperienz|experience|vacanz|holiday|vacation|viaggio|\btrip\b|weekend"
                   r"|\bhotel\b|albergo|struttura|property|\bposto\b|\bplace\b|consigli|recommend|tornar|torner|\breturn"
                   r"|come back|coming back|be back|nel complesso|overall|in generale|great time|wonderful time|lovely time"
                   r"|ci siamo trovat|delus|disappoint|waste|\bpity\b|peccato|senza infamia|\bgem\b|\bperla\b|aufenthalt")
# categorie che lo zero-shot assegna troppo spesso: valgono solo con le parole (sul set di verifica rumore aveva il 32%-60% di precisione)
SOLO_CON_PAROLE = {"rumore", "wi-fi e internet", "prenotazione e cancellazione", "check-in e reception"}
# lo zero-shot decide solo i pezzi senza parole chiave, e solo se abbastanza sicuro (sotto -> "altro")
SOGLIA_RISERVA = 0.4
PAROLE_RE = {c: re.compile(p, re.I) for c, p in PAROLE_CATEGORIE.items()}
CAMERA_RE, GIUDIZIO_RE = re.compile(PAROLE_CAMERA, re.I), re.compile(PAROLE_GIUDIZIO, re.I)


def decide_regola(pezzo: str) -> bool:
    """True se il pezzo ha già la categoria da una regola o da parole chiave (lo zero-shot non serve)."""
    return bool(giudizio(pezzo) or CANCELLAZIONE_NEUTRA.search(pezzo)
                or any(pat.search(pezzo) for pat, _ in CATEGORIE_MANO)
                or any(r.search(pezzo) for r in PAROLE_RE.values()) or CAMERA_RE.search(pezzo) or GIUDIZIO_RE.search(pezzo))


def categorie_pezzo(pezzo: str, info: dict, soglia: float, delta: float) -> list:
    """Categorie di un pezzo: [(categoria, score)]. Ordine: a mano, parole, camera, giudizio generale, zero-shot."""
    mano = next((c for pat, c in CATEGORIE_MANO if pat.search(pezzo)), None)
    if mano:
        return [(mano, 1.0)]
    parole = [c for c, r in PAROLE_RE.items() if r.search(pezzo)]
    if parole:
        return [(c, 1.0) for c in parole]
    if CAMERA_RE.search(pezzo):
        return [("camera", 1.0)]
    if GIUDIZIO_RE.search(pezzo):
        return [(CATEGORIA_GIUDIZIO, 1.0)]
    ordine = [(c, s) for c, s in sorted(info["categorie"].items(), key=lambda x: -x[1]) if c not in SOLO_CON_PAROLE]
    if len(ordine) < 2:  # zero-shot non calcolato (il pezzo aveva parole chiave quando è stato analizzato)
        return [(CATEGORIA_ALTRO, 0.0)]
    (c1, s1), (c2, s2) = ordine[0], ordine[1]
    if s1 < max(soglia, SOGLIA_RISERVA):
        return [(CATEGORIA_ALTRO, s1)]
    return [(c1, s1), (c2, s2)] if s2 >= soglia and s1 - s2 <= delta else [(c1, s1)]


def sentiment_pezzo(pezzo: str, tre: dict) -> str:
    """Sentiment di un pezzo dai tre punteggi di cardiffnlp {positivo, neutro, negativo}, con le correzioni."""
    s = max(tre, key=tre.get)  # pyright: ignore[reportCallIssue, reportArgumentType]  (identico al notebook)
    if s == "neutro":
        polo = "positivo" if tre["positivo"] >= tre["negativo"] else "negativo"
        if tre[polo] >= SOGLIA_POLARE:
            s = polo
    if TIEPIDI.search(pezzo):
        s = "neutro"
    if SARCASMO.search(pezzo):
        s = "negativo"
    elif AVVERSATIVO.search(pezzo) and s == "neutro":
        s = "negativo"
    return s


def pulisci(testo: str) -> str:
    """Toglie la punteggiatura ripetuta (!!! -> !) e gli spazi doppi."""
    testo = re.sub(r"([!?.,;])\1+", r"\1", testo)
    return re.sub(r"\s+", " ", testo).strip()


# voti_espliciti/togli_voti: identiche al notebook (cella Modelli), modificarle qui E lì.
def voti_espliciti(testo: str) -> list:
    """I voti dell'ospite nel testo (match di VOTO), senza le stelle che indicano la categoria dell'hotel."""
    return [m for m in VOTO.finditer(testo)
            if not (m.group(2) and (STELLE_PRIMA.search(testo[:m.start()]) or STELLE_DOPO.match(testo[m.end():])))]


def togli_voti(testo: str) -> str:
    """Toglie dal testo i voti espliciti (si usano a parte); "hotel 4 stelle" resta."""
    for m in reversed(voti_espliciti(testo)):
        testo = testo[:m.start()] + " " + testo[m.end():]
    return testo


def voto(testo: str) -> str | None:
    """Sentiment dato da un voto esplicito: x/10, x stelle (non "hotel 4 stelle"), 10 e lode."""
    voti = voti_espliciti(testo)
    if not voti:
        return None
    m = voti[0]
    if m.group(1):
        v = int(m.group(1))
        return "negativo" if v <= 4 else "neutro" if v <= 6 else "positivo"
    if m.group(2):
        v = int(m.group(2))
        return "negativo" if v <= 2 else "neutro" if v == 3 else "positivo"
    return "positivo"  # 10 e lode


def voto_da_probabilita(prob: dict | None, temperatura: float | None = None) -> float | None:
    """Voto 1-10 dalle probabilità del modello addestrato: 1 + 9 * (P(pos) + 0.5 * P(neutro)).
    La temperatura ammorbidisce le probabilità come se i logit fossero divisi per lei (p ** (1/T), poi somma 1)."""
    if not prob or not all(k in prob for k in ("positivo", "neutro", "negativo")):
        return None
    t = VOTO_TEMPERATURA if temperatura is None else temperatura
    p = {k: max(prob[k], 1e-12) ** (1 / t) for k in ("positivo", "neutro", "negativo")}
    somma = sum(p.values())
    return round(1 + 9 * (p["positivo"] + 0.5 * p["neutro"]) / somma, 1)


def voto_recensione(prob: dict | None) -> float | None:
    """Voto 1-10 della recensione: solo dal modello addestrato (None se manca)."""
    return voto_da_probabilita(prob)


def giudizio(pezzo: str) -> str | None:
    p = pezzo.lower().strip(" .!?")
    for s, pat in GIUDIZI.items():
        if re.fullmatch(pat, p):
            return s
    return None


def n_parole(s: str) -> int:
    return len(re.findall(r"[\w'-]+", s))


# code che completano il pezzo precedente: non diventano un pezzo a sé
CODE = re.compile(
    r"niente di più|niente di speciale|nothing special|easy to find|it shows|si vede|molto apprezzate"
    r"|coda di mezz'ora|anche con prodotti locali|perfect for remote work|ho potuto lavorare senza problemi"
    r"|fine for a short stay|sufficiente per due notti|abbiamo dormito benissimo|rifacevano la camera ogni giorno"
    r"|doccia potente|ben collegata|le indicazioni sono pessime|check-out entro le 11|check-out by 11am"
    r"|perfect to relax|perfetta per il relax|spero di tornare in futuro|hope to visit another time"
    r"|un po' di fretta|con una finestra sul cortile interno|abbiamo girato a lungo|molto utile", re.I)


def spezza(testo: str) -> list[str]:
    """Divide su . ; ! ? , e sui connettivi avversativi, senza perdere nessun pezzo.
    Restano attaccati al pezzo precedente: una sola parola dopo un connettivo
    ("polite but distant") e le code che lo completano ("Staff corretto, niente di più")."""
    testo = togli_voti(pulisci(testo))  # il voto si usa a parte
    pezzi = []
    for frase in re.split(r"[.;!?\n]+", testo):
        # segmenti con il separatore che li precede ("," o un connettivo)
        segmenti, sep, inizio = [], "", 0
        for m in re.finditer(rf"\s*(?:,\s*)?{CONNETTIVI}\s*|\s*,\s*", frase, flags=re.I):
            segmenti.append([sep, frase[inizio:m.start()].strip()])
            sep, inizio = m.group(0), m.end()
        segmenti.append([sep, frase[inizio:].strip()])
        segmenti = [s for s in segmenti if s[1]]
        uniti = []
        for sep, s in segmenti:
            dopo_connettivo = bool(re.search(CONNETTIVI, sep, flags=re.I))
            if uniti and (CODE.fullmatch(s.strip()) or (dopo_connettivo and n_parole(s) == 1)):
                uniti[-1] += sep.rstrip() + " " + s
            elif uniti and n_parole(uniti[-1]) == 1 and not re.search(CONNETTIVI, sep, flags=re.I):
                uniti[-1] += sep.rstrip() + " " + s  # "Quiet, cosy room": una parola sola va col seguente
            else:
                uniti.append(s)
        pezzi += [re.sub(r"\s+,", ",", u).strip(" ,") for u in uniti]
    return [p for p in pezzi if p]


_MODELLI_CARICATI = False


def carica_modelli():
    """Carica i modelli Hugging Face (la prima volta li scarica: serve internet).
    Nel notebook avveniva subito; qui solo se ci sono testi nuovi da analizzare."""
    global sentiment, zero_shot, sentiment_lunghi, USA_FT, tok_ft, mod_ft, _MODELLI_CARICATI
    if _MODELLI_CARICATI:
        return
    print("Modello di sentiment:", MODELLO_SENTIMENT)
    sentiment = pipeline("sentiment-analysis", model=MODELLO_SENTIMENT, top_k=None,  # tutti e tre i punteggi
                         truncation=True, max_length=512, device=DEVICE)  # oltre 512 token il testo viene tagliato
    zero_shot = pipeline("zero-shot-classification", model=MODELLO_ZERO_SHOT,
                         device=DEVICE)


    print("Modello per i testi lunghi:", MODELLO_LUNGHI)
    sentiment_lunghi = pipeline("sentiment-analysis", model=MODELLO_LUNGHI, top_k=None,
                                truncation=True, max_length=512, device=DEVICE)


    from transformers import AutoModelForSequenceClassification, AutoTokenizer  # pyright: ignore[reportMissingImports]

    try:  # da Hugging Face (MODELLO_FT = "utente/repo") o da una cartella locale
        tok_ft = AutoTokenizer.from_pretrained(MODELLO_FT)
        mod_ft = AutoModelForSequenceClassification.from_pretrained(MODELLO_FT).to("cuda" if DEVICE == 0 else "cpu").eval()
        USA_FT = True
        print("Modello addestrato per il sentiment complessivo:", MODELLO_FT)
    except OSError as errore:
        USA_FT = False
        print(f"Modello addestrato non caricato da {MODELLO_FT} ({errore.__class__.__name__}): "
              "il sentiment complessivo viene dalle regole e da nlptown")
    _MODELLI_CARICATI = True


USA_FT = False

FT_MAXLEN, FT_TESTA = 256, 128  # come nell'addestramento: testi lunghi -> primi 128 token + ultimi


def punteggi_ft(testi: list[str]) -> dict:
    """Modello addestrato sul testo intero: {testo: {positivo, neutro, negativo}}. Vuoto se il modello manca."""
    if not USA_FT:
        return {}
    testi = [t for t in dict.fromkeys(testi) if t.strip()]
    ids = []
    for t in testi:
        x = tok_ft(t, add_special_tokens=False)["input_ids"]
        if len(x) > FT_MAXLEN - 2:
            x = x[:FT_TESTA] + x[-(FT_MAXLEN - 2 - FT_TESTA):]
        ids.append([tok_ft.cls_token_id] + x + [tok_ft.sep_token_id])
    ordine = sorted(range(len(testi)), key=lambda i: len(ids[i]))  # lotti di lunghezza simile
    out = {}
    with torch.no_grad():
        for k in range(0, len(ordine), BATCH):
            lotto = ordine[k:k + BATCH]
            m = max(len(ids[i]) for i in lotto)
            x = torch.full((len(lotto), m), tok_ft.pad_token_id)
            a = torch.zeros((len(lotto), m), dtype=torch.long)
            for j, i in enumerate(lotto):
                x[j, :len(ids[i])] = torch.tensor(ids[i])
                a[j, :len(ids[i])] = 1
            p = torch.softmax(mod_ft(input_ids=x.to(mod_ft.device), attention_mask=a.to(mod_ft.device)).logits, -1).cpu()
            for j, i in enumerate(lotto):
                out[testi[i]] = {mod_ft.config.id2label[c]: float(p[j, c]) for c in range(p.shape[1])}
            if len(testi) > BLOCCO_STAMPA and (k // BATCH) % 50 == 0:
                print(f"  modello addestrato: {min(k + BATCH, len(testi))}/{len(testi)}")
    return out


def a_blocchi(modello, testi: list[str], nome: str, **opzioni) -> list:
    """Passa i testi al modello a blocchi; stampa l'avanzamento se sono tanti."""
    out = []
    for i in range(0, len(testi), BLOCCO_STAMPA):
        r = modello(testi[i:i + BLOCCO_STAMPA], batch_size=BATCH, **opzioni)
        out.extend([r] if isinstance(r, dict) else r)
        if len(testi) > BLOCCO_STAMPA:
            print(f"  {nome}: {min(i + BLOCCO_STAMPA, len(testi))}/{len(testi)}")
    return out


def punteggi_lunghi(testi: list[str]) -> dict:
    """nlptown sul testo intero, solo per i testi lunghi: 1-2 stelle negativo, 3 neutro, 4-5 positivo."""
    lunghi = [t for t in dict.fromkeys(testi) if len(t.strip()) > SOGLIA_LUNGO]
    if not lunghi:
        return {}
    out = {}
    for t, r in zip(lunghi, a_blocchi(sentiment_lunghi, [pulisci(t) for t in lunghi], "testi lunghi")):
        s = {int(d["label"][0]): float(d["score"]) for d in r}
        out[t] = {"positivo": s[4] + s[5], "neutro": s[3], "negativo": s[1] + s[2]}
    return out


def punteggi(testi: list[str]) -> dict:
    """Parte lenta: i modelli su testi interi e pezzi distinti. Restituisce i punteggi grezzi."""
    pezzi_testo = {t: spezza(t) for t in testi}
    pezzi = list(dict.fromkeys(p for ps in pezzi_testo.values() for p in ps))
    descrizioni = list(CATEGORIE.values())

    def tre(r) -> dict:  # [{label, score} x 3] -> {positivo, neutro, negativo}
        return {MAPPA[d["label"].lower()]: float(d["score"]) for d in (r if isinstance(r, list) else [r])}

    nome_di = {d: n for n, d in CATEGORIE.items()}
    testi_ok = [t for t in testi if t.strip()]
    s_testo = dict(zip(testi_ok, a_blocchi(sentiment, [pulisci(t) for t in testi_ok], "sentiment testi")))
    s_pezzo = dict(zip(pezzi, a_blocchi(sentiment, pezzi, "sentiment pezzi")))
    # lo zero-shot (la parte più lenta) serve solo ai pezzi che regole e parole chiave non classificano
    da_zs = [p for p in pezzi if not decide_regola(p)]
    z_pezzo = dict(zip(da_zs, a_blocchi(zero_shot, da_zs, "categorie pezzi", candidate_labels=descrizioni,
                                        multi_label=False, hypothesis_template=IPOTESI))) if da_zs else {}
    return {
        "pezzi_testo": pezzi_testo,
        "lungo": punteggi_lunghi(testi),
        "ft": punteggi_ft(testi),
        "testo": {t: max(tre(r).items(), key=lambda x: x[1]) for t, r in s_testo.items()},
        "pezzo": {p: {"tre": tre(s_pezzo[p]),
                      "categorie": {nome_di[l]: float(s) for l, s in zip(z_pezzo[p]["labels"], z_pezzo[p]["scores"])}
                                   if p in z_pezzo else {}}
                  for p in pezzi},
    }


def componi(testo: str, grezzi: dict, soglia: float = SOGLIA_CATEGORIA, delta: float = DELTA_SECONDA) -> dict:
    """Parte veloce: dalle regole e dai punteggi grezzi al risultato di un testo."""
    prob_vuota = grezzi.get("ft", {}).get(testo)
    vuoto = {"sentiment": "neutro", "score": 0.0, "metodo": "vuota", "sentiment_frasi": "neutro",
             "sentiment_testo": "neutro", "motivi": [], "prob_ft": prob_vuota,
             "voto": voto_recensione(prob_vuota)}
    pezzi = grezzi["pezzi_testo"].get(testo, [])
    if not testo.strip() or not pezzi:
        return vuoto
    motivi = []
    for p in pezzi:
        g = giudizio(p)
        info = grezzi["pezzo"][p]
        if g:
            motivi.append({"categoria": CATEGORIA_GIUDIZIO, "sentiment": g, "score_categoria": 1.0,
                           "citazione": p, "score_sentiment": 1.0, "regola": True})
            continue
        if CANCELLAZIONE_NEUTRA.search(p):
            motivi.append({"categoria": CATEGORIA_CANCELLAZIONE, "sentiment": "neutro", "score_categoria": 1.0,
                           "citazione": p, "score_sentiment": 1.0, "regola": True})
            continue
        s_p = sentiment_pezzo(p, info["tre"])
        scelte = categorie_pezzo(p, info, soglia, delta)
        for c, s in scelte:
            motivi.append({"categoria": c, "sentiment": s_p, "score_categoria": round(s, 3),
                           "citazione": p, "score_sentiment": round(info["tre"][s_p], 3), "regola": False})

    # sentiment ricavato dalle frasi (una volta per pezzo, senza i giudizi generali)
    per_pezzo = {}
    for m in motivi:
        if m["categoria"] != CATEGORIA_GIUDIZIO:
            per_pezzo.setdefault(m["citazione"], (m["sentiment"], m["score_sentiment"], m["categoria"]))
    segni = [s for s, _, _ in per_pezzo.values()]
    n_pos, n_neg = segni.count("positivo"), segni.count("negativo")
    s_frasi = "positivo" if n_pos > n_neg else "negativo" if n_neg > n_pos else "neutro"  # vince il segno con più pezzi
    usati = [sc for s, sc, _ in per_pezzo.values() if s == s_frasi]
    conf_frasi = round(sum(usati) / len(usati), 3) if usati else 0.0

    v = voto(pulisci(testo))
    lungo = grezzi.get("lungo", {}).get(testo)
    g0 = giudizio(pezzi[0])
    ft = grezzi.get("ft", {}).get(testo)
    if ft:  # modello addestrato: decide lui il sentiment complessivo
        finale = max((k for k in ft if k != "misto"), key=ft.get)  # v6 non ha "misto"; guardia per modelli v3 locali
        conf, metodo = round(ft[finale], 3), "modello addestrato"
    elif lungo:  # testo lungo: decide nlptown (le stelle citate spesso sono la categoria dell'hotel)
        finale = max(lungo, key=lungo.get)
        conf, metodo = round(lungo[finale], 3), "testo intero"
    elif v:
        finale, conf, metodo = v, 1.0, "voto"
    elif g0:
        finale, conf, metodo = g0, 1.0, "giudizio iniziale"
    elif per_pezzo and all(c == CATEGORIA_ALTRO for _, _, c in per_pezzo.values()):
        finale, conf, metodo = "neutro", conf_frasi, "nessuna categoria"
    else:
        finale, conf, metodo = s_frasi, conf_frasi, "frasi"
    st = grezzi["testo"].get(testo, ("neutro", 0.0))
    return {"sentiment": finale, "score": conf, "metodo": metodo, "sentiment_frasi": s_frasi,
            "sentiment_testo": st[0], "motivi": motivi, "prob_ft": ft, "voto": voto_recensione(ft)}


def analizza_tutti(testi: list[str]) -> dict:
    """Analizza molti testi insieme e restituisce {testo: risultato}."""
    grezzi = punteggi(testi)
    return {t: componi(t, grezzi) for t in testi}


def analizza(testo: str) -> dict:
    """Un solo testo (per le prove veloci)."""
    return analizza_tutti([testo])[testo]


# # prova veloce
# r = analizza("Camera pulitissima e personale gentilissimo, ma la colazione era scarsa e cara.")
# print(r["sentiment"], r["metodo"])
# for m in r["motivi"]:
#     print(f'{m["categoria"]:<25} {m["sentiment"]:<9} "{m["citazione"]}"')

# ---------------------------------------------------------------------------
# Punto di ingresso per la pipeline
# ---------------------------------------------------------------------------
def salva_sicuro(percorso: Path, contenuto: str) -> None:
    """Scrive su un file temporaneo e poi lo sostituisce al file vero (os.replace è atomico):
    se l'esecuzione si interrompe a metà, il file di prima resta intatto."""
    tmp = percorso.with_name(percorso.name + ".tmp")
    # pi-lens-ignore: unchecked-throwing-call-python
    with open(tmp, "w", encoding="utf-8", newline="") as f:
        f.write(contenuto)
    os.replace(tmp, percorso)


def _modello_addestrato() -> list | None:
    """Impronta del modello addestrato per la cache: file di una cartella locale (nome, dimensione,
    data di modifica), oppure per un repo Hugging Face il nome e il commit scaricato (snapshots/<commit>).
    Liste e non tuple: l'impronta salvata torna dal JSON come liste e deve risultare uguale."""
    if isinstance(MODELLO_FT, Path):
        if not MODELLO_FT.is_dir():
            return None
        return sorted([str(f.relative_to(MODELLO_FT)), f.stat().st_size, int(f.stat().st_mtime)]
                      for f in MODELLO_FT.rglob("*") if f.is_file())
    if _MODELLI_CARICATI and not USA_FT:
        return None
    try:
        from huggingface_hub import try_to_load_from_cache  # pyright: ignore[reportMissingImports]
        config_ft = try_to_load_from_cache(str(MODELLO_FT), "config.json")
    except Exception:
        return None
    return [str(MODELLO_FT), Path(config_ft).parent.name if isinstance(config_ft, str) else None]


def impronta_cache() -> dict:
    """Impronta della cache: modelli, soglie, regole e modello addestrato. Deve restare IDENTICA
    a quella del notebook (cella 3.2, formato 10) perché le due cache si possano scambiare."""
    regole = [CONNETTIVI, VOTO.pattern, STELLE_PRIMA.pattern, STELLE_DOPO.pattern, GIUDIZI,
              CANCELLAZIONE_NEUTRA.pattern, TIEPIDI.pattern, SARCASMO.pattern, AVVERSATIVO.pattern,
              [(p.pattern, c) for p, c in CATEGORIE_MANO], PAROLE_CATEGORIE, PAROLE_CAMERA, PAROLE_GIUDIZIO,
              sorted(SOLO_CON_PAROLE), CODE.pattern]
    return {"modelli": [MODELLO_SENTIMENT, MODELLO_ZERO_SHOT, MODELLO_LUNGHI], "categorie": CATEGORIE,
            "soglia": SOGLIA_CATEGORIA, "delta": DELTA_SECONDA, "ipotesi": IPOTESI,
            "polare": SOGLIA_POLARE, "lungo": SOGLIA_LUNGO, "riserva": SOGLIA_RISERVA,
            "ft_lunghezze": [FT_MAXLEN, FT_TESTA],
            "regole": hashlib.sha256(json.dumps(regole, ensure_ascii=False).encode("utf-8")).hexdigest(),
            "addestrato": _modello_addestrato(), "formato": 10}


def analizza_recensioni(testi: list, log=print) -> dict:
    """{testo: risultato} per i testi dati, usando la cache del notebook (OUT_DIR/cache_analisi.json).
    I modelli vengono caricati solo se qualche testo non è in cache."""
    OUT_DIR = Path(SENTIMENT_DIR)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    testi_unici = [t for t in dict.fromkeys(testi) if t and t.strip()]
    # Cache: i testi già analizzati con gli stessi modelli, categorie, soglie e regole
    # non vengono rifatti quando rilanci la pipeline (o cambi solo i dati).
    FILE_CACHE = OUT_DIR / "cache_analisi.json"
    impronta = impronta_cache()
    cache = {}
    if FILE_CACHE.exists():
        try:
            salvata = json.loads(FILE_CACHE.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            log(f"Sentiment: {FILE_CACHE} è illeggibile: la ricreo")
            salvata = {}
        if salvata.get("impronta") == impronta:
            cache = salvata["risultati"]
    mancanti = [t for t in testi_unici if t not in cache]
    if len(mancanti) < len(testi_unici):
        log(f"Sentiment: {len(testi_unici) - len(mancanti)} testi già in cache, da analizzare {len(mancanti)}")
    if mancanti:
        log(f"Sentiment: carico i modelli e analizzo {len(mancanti)} testi (sulla CPU può richiedere molto tempo)")
        carica_modelli()
        cache.update(analizza_tutti(mancanti))  # tutte le frasi insieme, a blocchi
        # dopo il caricamento il commit HF (o USA_FT) è noto: impronta definitiva, come nel notebook
        salva_sicuro(FILE_CACHE, json.dumps({"impronta": impronta_cache(), "risultati": cache},
                                            ensure_ascii=False))
    return {t: cache[t] for t in testi_unici}
