# Day 33 Super steps: OAuth 2.0 authorization code grant (sign up with Google)

Every click with where it is on the screen and what you see after it, in the order of the class. Hover over (or tap) an underlined word for a short reason. The short version is in the Steps tab.

Mostly theory. The only hands-on part was signing up on a website with an existing account, to see the authorization code grant from the user's side.

## 0. Where things are in the browser

- The **address bar** at the top shows which website you are really on. Watch it at every step below: it changes when the site hands you over to Google or Facebook and when you come back.
- A **private (incognito) window** is opened from the browser's menu (in Chrome: the three dots at the top right → **New Incognito window**, or **Ctrl+Shift+N**).

## 1. Sign up with Facebook (first try)

1. Open GeeksforGeeks → click **Sign up**. A sign-up box opens with the title "Please Login To Continue".
2. The box offers two ways: e-mail / password / institution at the top, and buttons for **Google**, **Facebook**, **LinkedIn**, **GitHub**.
3. Click **Facebook**. A Facebook consent page opens that reads "GeeksforGeeks is requesting access to: Your name and profile picture and email address", with two buttons: **Continue** and **Cancel**.

## 2. Sign up with Google (the run the class finished)

1. Open an [incognito window](#tip "So no existing login or cookies get in the way, and you see every screen of the flow.") → go to GeeksforGeeks → **Sign up**. The same sign-up box opens.
2. Click the **Google** button.
3. Look at the address bar: it now shows [accounts.google.com](#tip "The password is typed on Google's page, never on GeeksforGeeks. The site never sees it."). The page is Google's sign-in page, not GeeksforGeeks.
4. Type your Gmail address → **Next** → your password → **Next**, on that Google page.
5. A consent screen appears: "By continuing, Google will share your name, email address, language preference and profile picture with GeeksforGeeks." → click **Continue** (or cancel).
6. The address bar goes back to GeeksforGeeks; you are signed in and the account is created.
7. Open your **Profile** → **Edit profile**.

Expected: the email ID field is already filled in from Google (and the profile photo, if your Google account has one).

Zomato's sign-up dialog (full name, e-mail, or "Sign in as …" with Google) was also opened; Zomato is the client in the flow below.

## 3. What happened behind the screens

Drawn in class, not clicked. Only steps 1 to 6 show in your browser (you saw them in section 2); steps 7 to 12 happen between the servers, out of sight.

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
