# SETUP: "pip3 install -U pytest"
# RUN tests: "pytest"
import pytest
import requests
import json
import random
import os
import string

# define a URL to add onto for any backend tests
SERVER_URL = "http://127.0.0.1:8080"
TESTING_USERNAME = "testaccount-zacharyives"
TESTING_PASSWORD = "password"
TESTING_AFFILIATION = "NETS 2120"

# create one session for everything to use
s = requests.Session()
credentials = {
    "username": TESTING_USERNAME,
    "password": TESTING_PASSWORD
}
res = s.post(SERVER_URL + "/login", json=credentials)
assert res.status_code == 200

resJSON = json.loads(res.text);
assert resJSON["username"] == TESTING_USERNAME

# ------------------------- CHROMADB MATCHING TESTS -------------------------
# all tests hit endpoint: /:username/uploadProfilePhoto

def test_chromadb_fred_astaire():
    IMG_PATH_STRING = "/root/project-instalite-whenisthefinal/server/tests/integration/testing_images/fred_astaire.jpg"
    img_path = os.path.basename(IMG_PATH_STRING)
    with open(IMG_PATH_STRING, "rb") as image:
        files = {'profile_pic': (img_path, image, 'multipart/form-data', {'Expires': '0'}) }
        reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/uploadProfilePhoto"
        res = s.put(reqURL, files=files)

        # check to see if it worked!
        assert res.status_code == 201

        resJSON = json.loads(res.text);
        assert resJSON["message"] == "File uploaded & embedding updated."


def test_chromadb_bill_gates():
    IMG_PATH_STRING = "/root/project-instalite-whenisthefinal/server/tests/integration/testing_images/bill_gates.jpeg"
    img_path = os.path.basename(IMG_PATH_STRING)
    with open(IMG_PATH_STRING, "rb") as image:
        files = {'profile_pic': (img_path, image, 'multipart/form-data', {'Expires': '0'}) }
        reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/uploadProfilePhoto"
        res = s.put(reqURL, files=files)

        # check to see if it worked!
        assert res.status_code == 201

        resJSON = json.loads(res.text);
        assert resJSON["message"] == "File uploaded & embedding updated."


def test_chromadb_elon_musk():
    IMG_PATH_STRING = "/root/project-instalite-whenisthefinal/server/tests/integration/testing_images/elon_musk.jpg"
    img_path = os.path.basename(IMG_PATH_STRING)
    with open(IMG_PATH_STRING, "rb") as image:
        files = {'profile_pic': (img_path, image, 'multipart/form-data', {'Expires': '0'}) }
        reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/uploadProfilePhoto"
        res = s.put(reqURL, files=files)

        # check to see if it worked!
        assert res.status_code == 201

        resJSON = json.loads(res.text);
        assert resJSON["message"] == "File uploaded & embedding updated."

def test_chromadb_mark_zuckerberg():
    IMG_PATH_STRING = "/root/project-instalite-whenisthefinal/server/tests/integration/testing_images/mark_zuckerberg.jpeg"
    img_path = os.path.basename(IMG_PATH_STRING)
    with open(IMG_PATH_STRING, "rb") as image:
        files = {'profile_pic': (img_path, image, 'multipart/form-data', {'Expires': '0'}) }
        reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/uploadProfilePhoto"
        res = s.put(reqURL, files=files)

        # check to see if it worked!
        assert res.status_code == 201

        resJSON = json.loads(res.text);
        assert resJSON["message"] == "File uploaded & embedding updated."

def test_chromadb_mozart():
    IMG_PATH_STRING = "/root/project-instalite-whenisthefinal/server/tests/integration/testing_images/mozart.jpg"
    img_path = os.path.basename(IMG_PATH_STRING)
    with open(IMG_PATH_STRING, "rb") as image:
        files = {'profile_pic': (img_path, image, 'multipart/form-data', {'Expires': '0'}) }
        reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/uploadProfilePhoto"
        res = s.put(reqURL, files=files)

        # check to see if it worked!
        assert res.status_code == 201

        resJSON = json.loads(res.text);
        assert resJSON["message"] == "File uploaded & embedding updated."

# PNG TEST FILE
def test_chromadb_taylor_swift():
    IMG_PATH_STRING = "/root/project-instalite-whenisthefinal/server/tests/integration/testing_images/taylor_swift.png"
    img_path = os.path.basename(IMG_PATH_STRING)
    with open(IMG_PATH_STRING, "rb") as image:
        files = {'profile_pic': (img_path, image, 'multipart/form-data', {'Expires': '0'}) }
        reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/uploadProfilePhoto"
        res = s.put(reqURL, files=files)

        # check to see if it worked!
        assert res.status_code == 201

        resJSON = json.loads(res.text);
        assert resJSON["message"] == "File uploaded & embedding updated."

def test_chromadb_will_smith():
    IMG_PATH_STRING = "/root/project-instalite-whenisthefinal/server/tests/integration/testing_images/will_smith.jpg"
    img_path = os.path.basename(IMG_PATH_STRING)
    with open(IMG_PATH_STRING, "rb") as image:
        files = {'profile_pic': (img_path, image, 'multipart/form-data', {'Expires': '0'}) }
        reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/uploadProfilePhoto"
        res = s.put(reqURL, files=files)

        # check to see if it worked!
        assert res.status_code == 201

        resJSON = json.loads(res.text);
        assert resJSON["message"] == "File uploaded & embedding updated."

def test_chromadb_invalid():
    IMG_PATH_STRING = "/root/project-instalite-whenisthefinal/server/tests/integration/testing_images/fail.txt"
    img_path = os.path.basename(IMG_PATH_STRING)
    with open(IMG_PATH_STRING, "rb") as image:
        files = {'profile_pic': (img_path, image, 'multipart/form-data', {'Expires': '0'}) }
        reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/uploadProfilePhoto"
        res = s.put(reqURL, files=files)

        # check to see if it didn't work
        assert res.status_code == 500
