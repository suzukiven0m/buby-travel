-- Schema AI del team DA. Separato dal DW (buby_travel_dw, zona contratto).
-- Eseguito automaticamente da classifica.py al primo avvio.
CREATE SCHEMA IF NOT EXISTS buby_travel_ai;
CREATE TABLE IF NOT EXISTS buby_travel_ai.testi_classificati (
    id_testo        TEXT PRIMARY KEY,              -- 'rec:REC-0001' / 'req:REQ-0001'
    tipo            TEXT NOT NULL CHECK (tipo IN ('recensione','richiesta')),
    id_struttura    CHAR(3),                       -- nullable: lookup da strutture (nome UNIQUE)
    titolo          TEXT,
    testo           TEXT NOT NULL,
    lingua          TEXT NOT NULL DEFAULT 'it',
    ricevuto_il     DATE,
    sentiment       TEXT CHECK (sentiment IN ('positivo','neutro','negativo')),
    urgenza         INT  CHECK (urgenza BETWEEN 0 AND 2),
    categoria       TEXT,                          -- categoria reale dominante dai motivi (12 categorie)
    confidence      JSONB,                         -- {"sentiment":{...},"urgenza":{"score":..,"metodo":"regole"},"categoria":{...}}
    classificatore  TEXT NOT NULL,                 -- label del metodo: 'sentiment-reale' | 'mock' | 'jev-*'
    fonte           TEXT,                          -- provenienza sentiment: servizio|modello locale|precalcolato|mock
    classificato_il TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Migrazione idempotente per la tabella già esistente (300 righe del tutorial):
-- mai DROP/recreate (perdita dati). ADD COLUMN IF NOT EXISTS + CHECK allargato.
ALTER TABLE buby_travel_ai.testi_classificati ADD COLUMN IF NOT EXISTS fonte TEXT;
DO $$
BEGIN
    ALTER TABLE buby_travel_ai.testi_classificati
        DROP CONSTRAINT IF EXISTS testi_classificati_classificatore_check;
    ALTER TABLE buby_travel_ai.testi_classificati
        ADD CONSTRAINT testi_classificati_classificatore_check
        CHECK (classificatore IN ('mock','jev-latest','jev-1.13','sentiment-reale'));
END $$;

CREATE INDEX IF NOT EXISTS idx_testi_sentiment ON buby_travel_ai.testi_classificati (sentiment);
CREATE INDEX IF NOT EXISTS idx_testi_struttura ON buby_travel_ai.testi_classificati (id_struttura);
