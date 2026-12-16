"""Genera 30 email ospiti fittizie (REQ-0001...REQ-0030) in data/richieste_demo.csv.

Tutto deterministico: nessuna casualità, stesso output a ogni run.
I testi sono inventati per la demo: nessun dato reale di ospiti.
"""

import csv
from datetime import date, timedelta
from pathlib import Path

BASE = Path(__file__).resolve().parent

# (titolo, testo): 30 email fittizie, mix di reclami, domande e complimenti.
EMAIL = [
    ("Rimborso urgente", "La camera era sporca e il bagno aveva muffa. Chiedo il rimborso subito, è inaccettabile."),
    ("Info prezzo weekend", "Vorrei sapere il prezzo per due notti in camera doppia nel weekend del 20 agosto."),
    ("Soggiorno splendido", "Staff gentilissimo e vista mozzafiato sul lago. Torneremo sicuramente, grazie di tutto."),
    ("Arrivo tardi", "Il nostro volo arriva alle 23. Per favore confermate che il check-in notturno è possibile."),
    ("Rumore notturno", "Non abbiamo dormito per il rumore in corridoio. Per favore rispondete, vorremmo un cambio camera."),
    ("Parcheggio", "Il parcheggio è incluso nella tariffa? Abbiamo un'auto grande, serve un posto coperto."),
    ("Colazione fredda", "La colazione era fredda e con poca scelta. Deluso, mi aspettavo di meglio."),
    ("Sconto lungo soggiorno", "Restiamo tre settimane: è previsto uno sconto sul prezzo totale?"),
    ("Vista incantevole", "La posizione è perfetta, a due passi dal centro e con una vista splendida. Ottimo soggiorno."),
    ("Acqua calda assente", "Da due giorni non c'è acqua calda. Urgente: abbiamo bambini piccoli, intervenite subito."),
    ("Lenzuola da cambiare", "I lenzuola non erano puliti all'arrivo. Segnalo il problema per la pulizia."),
    ("Domanda spiaggia", "La spiaggia convenzionata è lontana? Vorrei informazioni per organizzare le giornate."),
    ("Wifi lento", "Il wifi non funzionava in camera. Servizio da rivedere, peccato perché il resto era ottimo."),
    ("Grazie mille", "Accoglienza eccellente e personale disponibile. Consiglio questo hotel a tutti."),
    ("Conferma prenotazione", "Potete confermare la prenotazione di settembre? Restiamo in attesa di una vostra risposta."),
    ("Riscaldamento rotto", "Il riscaldamento era rotto e la camera fredda. Pessima esperienza, mai più."),
    ("Tariffa bambini", "I bambini pagano la tariffa intera? Vorrei capire il costo finale per la famiglia."),
    ("Spa chiusa", "La spa era chiusa senza avviso. Deluso, avevamo scelto l'hotel proprio per quello."),
    ("Check-out posticipato", "Possiamo fare il check-out alle 14 invece che alle 10? Partiamo nel pomeriggio."),
    ("Camera meravigliosa", "Camera pulitissima e balcone fantastico. Soggiorno perfetto, complimenti allo staff."),
    ("Reclamo prenotazione persa", "All'arrivo la prenotazione non risultava. Vergogna, abbiamo aspettato un'ora. Chiedo un rimborso."),
    ("Navetta aeroporto", "C'è una navetta dall'aeroporto? Quanto costa e con che frequenza passa?"),
    ("Animali ammessi", "Possiamo portare un cane di taglia piccola? Vorrei informazioni prima di prenotare."),
    ("Rumore lavori", "Lavori edili dalle 7 del mattino, impossibile riposare. Inaccettabile, segnalate subito il problema."),
    ("Colazione superba", "Colazione superba e personale attento. Una vacanza meravigliosa, torneremo."),
    ("Fattura", "Potete inviare la fattura del soggiorno? Serve per la nostra contabilità, appena possibile."),
    ("Letto scomodo", "Il materasso era scomodo e abbiamo dormito male. Peccato, la posizione era ottima."),
    ("Prezzo troppo alto", "Il prezzo pagato era troppo alto rispetto ai servizi offerti. Chiedo un partial rimborso."),
    ("Escursioni consigliate", "Quali escursioni consigliate in zona? Vorremmo organizzare qualcosa per questa settimana."),
    ("Tutto impeccabile", "Pulizia impeccabile, cena eccellente e staff accogliente. Grazie, soggiorno bellissimo."),
]


def main():
    out = BASE / "data" / "richieste_demo.csv"
    out.parent.mkdir(parents=True, exist_ok=True)
    inizio = date(2025, 6, 1)
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["id_richiesta", "titolo", "testo", "lingua", "ricevuto_il"])
        for i, (titolo, testo) in enumerate(EMAIL, start=1):
            w.writerow([
                f"REQ-{i:04d}",
                titolo,
                testo,
                "it",
                (inizio + timedelta(days=i)).isoformat(),
            ])
    print(f"{len(EMAIL)} email fittizie scritte in {out.relative_to(BASE)}")


if __name__ == "__main__":
    main()
