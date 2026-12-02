import os

import psycopg2
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def dw():
    """Connessione diretta al DW per le query di controllo dei KPI."""
    conn = psycopg2.connect(os.environ["DATABASE_URL"], options="-c search_path=buby_travel_dw")
    yield conn
    conn.close()
