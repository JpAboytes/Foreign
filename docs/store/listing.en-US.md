# Store listing: en-US (DRAFT)

Status: draft for owner review. Nothing has been sent to App Store Connect or Play Console. Features are described only as they exist in the code on 2026-11-28, plus community (2026-12-23) and rides and plans (2026-12-25). Character counts were computed with a script (Python `len()`).

| Field | Store | Limit | Characters |
|---|---|---|---|
| Name | Apple and Google | 30 | 26 |
| Subtitle | Apple | 30 | 28 |
| Short description | Google | 80 | 75 |
| Promotional text | Apple | 170 | 121 |
| Keywords | Apple | 100 | 96 |
| Full description | Apple and Google | 4000 | 2606 |

## Name
```
Foreign: student community
```
## Subtitle (iOS)
```
Community for out-of-towners
```
## Short description (Google Play)
```
Community for students away from home: forum, map, mentors, chat and rides.
```
## Promotional text (iOS)
```
New city, new school? Find recommended places, get answers in the forum, talk to mentors and ask your friends for a ride.
```
## Keywords (iOS, comma separated, no spaces)
```
students,out of town,university,mentors,forum,map,rides,chat,community,recommendations,roommates
```
## Full description
The "Rides" paragraph describes the feature turned on. If the build ships with `EXPO_PUBLIC_RAITES_ENABLED` off, use: "Rides between friends. Ask the friends you choose for a ride: pick the destination on the map, they get a notification and, once someone accepts, you see their route".

The "Plans" paragraph also describes the feature turned on. If the build ships with `EXPO_PUBLIC_PLANES_ENABLED` off, remove it and do not mention plans under "A safer community".
```
Foreign is the app for students who moved away from home to study: get to know your new city, get answers and build a community.

WHAT YOU CAN DO

Community feed
Share posts with text and images, like and comment on what other students post.

Questions and answers forum
Ask what you need to know (where to rent, how to get around, paperwork, life in the city) and answer to help the ones who arrive after you. You can like and comment on answers.

Students like you
Find people from your campus, your home state or with your same interests, and see what you have in common before adding them. If you would rather not appear in suggestions, turn it off in Settings.

Recommendations map
Discover what the community recommends near your campus: food, housing, transport, fun and more. Add your own places with photos and a rating, and choose whether the whole community or only your friends can see them. The map uses your location only while the app is open, and you can use the app without granting the permission.

Mentors
Meet mentors who have been through the same thing, check their topics and availability and message them in chat.

Friends and chat
Send friend requests, talk in direct messages and get notified when someone writes to you.

Rides
At participating universities, verify your school email and find who is driving to your hometown: ask for a seat or post your trip with city, day, time and seats. Only people with a verified email from your school can see it. Need one right now? Ask your friends from the map. The app does not handle payments, and charging for profit is not allowed.

Plans
Set something up for today or the next 14 days: tacos, a pickup game, a study session. Add a place, a time and a number of spots, and choose whether your campus or only your friends can see it. Whoever is in taps "Yo jalo" and joins the plan's group chat. For ages 18 and over; we ask everyone to meet in public places.

Notifications
Stay on top of comments, messages, friend requests and other activity, inside the app and with optional push notifications.

Your profile
Add your name, campus, home state, interests and a profile photo. Sign in with email, Google or Apple.

A SAFER COMMUNITY

- Report posts, comments, plans, messages or users that break the rules; our moderation team reviews every report.
- Block anyone: you will stop seeing their content.
- By creating an account you accept the Terms and Conditions.
- You can delete your account and your data at any time from Settings.

Foreign is for higher-education students. Download the app and make your new city feel like home.
```
## Suggested category
- Apple: primary Social Networking; secondary Education.
- Google Play: Social (alternative: Education).

## URLs
| Field | URL | Status |
|---|---|---|
| Support (Apple, required) | PENDING (https://DOMAIN/support) | PENDING |
| Marketing (Apple, optional) | PENDING (https://DOMAIN/) | PENDING |
| Privacy policy | PENDING: publish `docs/web/privacidad.html` at a public URL | PENDING |
| Account deletion (Google Data Safety) | PENDING: publish `docs/web/borrar-cuenta.html` at a public URL | PENDING |
| Terms and Conditions | PENDING: publish `docs/web/terminos.html` | PENDING |
| Contact email | privacidad@foreign.mx (placeholder, must be validated) | PENDING |

Note: the privacy and deletion pages are currently written in Spanish only; consider an English version for the en-US listing.

## What's New (first version)
```
First release of Foreign.
```
