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

# create one session for everything to use
s = requests.Session()
credentials = {
    "username": TESTING_USERNAME,
    "password": TESTING_PASSWORD
}
res = s.post(SERVER_URL + "/login", json=credentials)

# check to see if it worked!
assert res.status_code == 200

resJSON = json.loads(res.text);
assert resJSON["username"] == TESTING_USERNAME
USER_ID = resJSON["userid"]

# ------------------------- WEBSOCKET TESTS -------------------------

# GET /:username/messages
def test_get_messages():
    reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/messages"
    res = s.get(reqURL)

    # check to see if it worked!
    assert res.status_code == 200

    resJSON = json.loads(res.text);
    assert 'results' in resJSON


# POST /:username/messages (messages)
def test_post_messages():
    reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/messages"

    message = {
        "title": "test post",
        "content": "test post contents aaaaaaaaa",
    }
    res = s.post(reqURL, json=message)

    # check to see if it worked!
    assert res.status_code == 201

    resJSON = json.loads(res.text);
    assert resJSON["message"] == "Message sent."

# POST /:username/messages (messages) with id in struct
def test_post_messages_with_id_in_struct():
    reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/messages"

    message = {
        "title": "test post",
        "content": "test post contents aaaaaaaaa",
        "chatId": 1
    }
    res = s.post(reqURL, json=message)

    # check to see if it worked!
    assert res.status_code == 201

    resJSON = json.loads(res.text);
    assert resJSON["message"] == "Message sent."

# POST /:username/messages/:chatId (messages)
def test_post_messages_with_id():
    reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/messages/1"

    message = {
        "title": "test post",
        "content": "test post contents aaaaaaaaa",
    }
    res = s.post(reqURL, json=message)

    # check to see if it worked!
    assert res.status_code == 201

    resJSON = json.loads(res.text);
    assert resJSON["message"] == "Message sent."

# POST /:username/createGroupChat
def test_create_group_chat():
    reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/createGroupChat"

    gcJSON = {
        "userIds": [1]
    }
    res = s.post(reqURL, json=gcJSON)

    # check to see if it worked!
    assert res.status_code in [201, 409]

    resJSON = json.loads(res.text)
    if res.status_code == 201:
        assert "chat_id" in resJSON

# POST /:username/leaveChat
def test_leave_groupchat():
    reqURL = SERVER_URL + "/" + TESTING_USERNAME + "/leaveChat"

    leaveJSON = {
        "userId": USER_ID
    }
    res = s.post(reqURL, json=leaveJSON)

    # check to see if it worked!
    assert res.status_code == 200

    resJSON = json.loads(res.text)
    assert resJSON["message"] == "Left chat successfully."


