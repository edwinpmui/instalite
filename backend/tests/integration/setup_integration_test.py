# SETUP: "pip3 install -U pytest"
# RUN tests: "pytest"
import pytest
import requests
import json
import random
import string

# define a URL to add onto for any backend tests
SERVER_URL = "http://127.0.0.1:8080"
TESTING_USERNAME = "testaccount-zacharyives"
TESTING_PASSWORD = "password"

# ------------------------- HELPER FUNCTIONS & SETUP -------------------------

# make a requests.Session() at startup to store cookies
@pytest.fixture
def session():
    with requests.Session() as s:
        yield s

# /register endpoint first to make sure account we're logging into exists
def test_register(session):
    payload = {
        "username": TESTING_USERNAME,
        "linked_nconst": "nm0000000",
        "password": TESTING_PASSWORD,
        "firstname": "Zachary",
        "lastname": "Ives",
        "email": "zacharyives@gmail.com",
        "birthday": "2000-01-01",
        "affiliation": "NETS 2120",
        "hashtags": None,
        "similaractors": None
    }

    res = session.post(SERVER_URL + "/register", json=payload)
    assert res.status_code in [201, 409]

    if res.status_code == 201:
        # Registration succeeded
        data = res.json()
        assert "user" in data
        assert data["user"] == TESTING_USERNAME
    else:
        # Possibly the user already existed
        data = res.json()
        assert "error" in data

# ------------------------- SETUP TESTS -------------------------

# Test /hello endpoint to make sure connection works
def test_hello():
    res = requests.get(SERVER_URL + "/hello")

    # make sure request worked
    assert res.status_code == 200

    # then compare its value!
    resJSON = json.loads(res.text);
    assert resJSON["message"] == "Hello, world!"

# /logout before login
def test_logout():
    res = requests.post(SERVER_URL + "/logout")
    assert res.status_code == 200
    
    resJSON = json.loads(res.text);
    assert resJSON["message"] == "You were successfully logged out."

# /login
def test_login(session):
    credentials = {
        "username": TESTING_USERNAME,
        "password": TESTING_PASSWORD
    }

    res = session.post(SERVER_URL + "/login", json=credentials)

    # check to see if it worked!
    assert res.status_code == 200

    resJSON = json.loads(res.text);
    assert resJSON["username"] == TESTING_USERNAME
