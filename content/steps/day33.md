# Day 33 Steps: OAuth 2.0 authorization code grant (sign up with Google)

Only the clicks, values and code from the class, in order. Hover over (or tap) an underlined word for a short reason. The explanations are in the other tabs.

Mostly theory. The only hands-on part was signing up on a website with an existing account, to see the authorization code grant from the user's side.

## 1. Sign up with Facebook (first try)

1. Open GeeksforGeeks → **Sign up** ("Please Login To Continue").
2. Options shown: e-mail / password / institution, or **Google**, **Facebook**, **LinkedIn**, **GitHub**.
3. Click **Facebook** → the consent page reads "GeeksforGeeks is requesting access to: Your name and profile picture and email address" → **Continue** or **Cancel**.

## 2. Sign up with Google (the run the class finished)

1. Open an [incognito window](#tip "So no existing login or cookies get in the way, and you see every screen of the flow.") → GeeksforGeeks → **Sign up**.
2. Click **Google**.
3. Look at the address bar: you are now on [accounts.google.com](#tip "The password is typed on Google's page, never on GeeksforGeeks. The site never sees it.").
4. Enter your Gmail address and password there.
5. Consent screen: "By continuing, Google will share your name, email address, language preference and profile picture with GeeksforGeeks." → **Continue**.
6. You are sent back to GeeksforGeeks; the account is created.
7. **Profile** → **Edit profile**.

Expected: the email ID is filled in from Google (and the profile photo, if your Google account has one).

Zomato's sign-up dialog (full name, e-mail, or "Sign in as …" with Google) was also opened; Zomato is the client in the flow below.

## 3. What happened behind the screens

Class example: Ramesh signs up on Zomato with Facebook.

| # | Who | What | Where |
|---|---|---|---|
| 1 | Ramesh | clicks the Facebook button | browser |
| 2 | Zomato | redirects to Facebook's login page, with its redirect URI | browser |
| 3 | Ramesh | enters his Facebook username and password, on Facebook | browser |
| 4 | Facebook | shows the consent page | browser |
| 5 | Ramesh | clicks OK | browser |
| 6 | Facebook auth server | sends an authorization code to Zomato's redirect URI | browser |
| 7 | Zomato | sends code + client ID + client secret to the token endpoint | back end |
| 8 | Facebook auth server | returns an access token | back end |
| 9 | Zomato | calls GET profile with the token | back end |
| 10 | Facebook resource server | asks the auth server to validate the token | back end |
| 11 | Facebook resource server | returns only the consented details | back end |
| 12 | Zomato | creates the account | back end |

- Zomato [registered with Facebook beforehand](#tip "Registration gives the client its client ID and secret and records its redirect URI. Without it the 'Login with Facebook' button could not exist.").
- The code is [swapped for a token in the back end](#tip "The code passes through the browser, so it can be seen. Swapping it needs the client secret, which only Zomato's server has.").
- Zomato gets [GET only](#tip "Consent covered reading a few profile details. No POST, PATCH or DELETE, so it cannot change Ramesh's Facebook data.").

## 4. Words to match to the flow

| Term | In the Zomato example |
|---|---|
| Resource owner | Ramesh |
| Client | Zomato |
| Authorization server | Facebook's auth server (at work: Okta, Auth0) |
| Resource server | Facebook's resource server (for us: the API on the worker) |
| Authorization code | the temporary code sent to the redirect URI |
| Access token | what Zomato sends to call the resource (class: lives 1, 2 or 24 hours) |
| Refresh token | longer-lived; the client sends it to get a new access token |
| Scope | the permissions asked for, e.g. read / read, write / read, write, delete |
| Grant type | how the token is obtained: authorization code (today), client credentials and resource owner password (Day 34) |
| Redirect URI | where the auth server sends the user and the code back |

A refresh token is [sent by the client](#tip "Nothing renews by itself. The client sends the refresh token to the token endpoint to get a new access token.").

OAuth is for [authorization](#tip "OAuth grants restricted access. Checking identity is done by OpenID Connect on top of it, though people call both 'OAuth'."); authentication comes first.
