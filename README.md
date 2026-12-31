# Meet Me Community — Social App by Yogesh Srivastava

[Project overview, setup and Android guide](https://yogesh-dev02.github.io/Portfolio/projects/meetme-community/)

[Web app](https://meetme-community.pages.dev/) · [Public getting-started guide](https://meetme-community.pages.dev/about/) · [Android source](https://github.com/Yogesh-dev02/MeetMe/tree/meet-me-android) · [Android test APK (internal v1.2)](./Meet-Me-1.3.apk)

MeetMe is a social app for sharing posts and stories, chatting with friends and making calls.

## Production deployment

Cloudflare Pages currently builds the `meet-me/` directory of [Yogesh-dev02.github.io](https://github.com/Yogesh-dev02/Yogesh-dev02.github.io/tree/main/meet-me). Changes to this standalone source repository must be mirrored into that directory to update the live site. The production URL is the only canonical public app URL.

## Explore the project

| Component | Where to start |
| --- | --- |
| Web client | [index.html](index.html) contains the interface and application logic. |
| Notifications | [Push setup](push/README.md) covers the server function and database scripts. |
| Calls | [TURN function](turn/index.ts) handles relay credentials. |
| Android | The [meet-me-android branch](https://github.com/Yogesh-dev02/MeetMe/tree/meet-me-android) contains the Gradle project. |

The local server serves the web client only. The imported client can contact live services. Use test accounts and a separate backend for development. Keep service credentials out of browser code and Git.

## Source downloads

- [Web app bundle and backend scripts (.zip)](https://github.com/Yogesh-dev02/MeetMe/archive/refs/heads/main.zip)
- [Android Studio project (.zip)](https://github.com/Yogesh-dev02/MeetMe/archive/refs/heads/meet-me-android.zip)

## Google Search Console

[Open MeetMe in Search Console](https://search.google.com/search-console?resource_id=https%3A%2F%2Fmeetme-community.pages.dev%2F) · [Sitemap report](https://search.google.com/search-console/sitemaps?resource_id=https%3A%2F%2Fmeetme-community.pages.dev%2F)

Sign in with a Google account that has access to the MeetMe property to view reports.

| Published file | Repository source |
| --- | --- |
| [Sitemap](https://meetme-community.pages.dev/sitemap.xml) | [sitemap.xml](./sitemap.xml) |
| [Crawler instructions](https://meetme-community.pages.dev/robots.txt) | [robots.txt](./robots.txt) |
| [Site verification](https://meetme-community.pages.dev/google9e828e3ac6dacc19.html) | [Verification file](./google9e828e3ac6dacc19.html) |

## Android release updates

The app checks [release.json](./release.json) on launch, when returning to the foreground and while open. An installed Android client shows an update only when the manifest has `channel: release` and a higher `versionCode` than the installed build. Browser visitors can still download a test build from the download page. The current file points to the existing test APK (internal 1.2/versionCode 4 despite its historic filename). Do not change it until the signed upgrade APK is uploaded and verified on the live site.

The Android 1.4 release candidate builds successfully in GitHub Actions (debug APK and unsigned AAB). Firebase project creation is pending; native closed-app push, release signing and physical-device tests are not yet complete. It includes an improved photo capture/save/post flow, native Firebase notification integration, and memory-saving rendering. It is not an installed or verified store release. See [push setup](push/README.md) for native notification configuration and [Android source](https://github.com/Yogesh-dev02/MeetMe/tree/meet-me-android) for build/release checks.

## Check the Android update prompt

With Node.js 24, run `node --test tests/release.test.mjs` from the repository root. The [release tests](tests/release.test.mjs) simulate an older installation, a current installation and a browser visitor. They also check that the APK named in the manifest exists. Run `node --test tests/*.test.mjs` for the full web suite. Test a signed upgrade on an Android device before publishing it.

## Feed startup and offline use

On a repeat visit, Home can show excerpts and small thumbnails from up to three of the signed-in member’s own posts while the network request runs. This preview expires after six hours. The app also remembers up to six post IDs to request recent posts and recheck access. Other members’ text and photos need an online check before display. Signing out or switching accounts clears the previous account’s preview. See the [startup tests](tests/home-start.test.mjs) and [feed checks](tests/feed-preview.test.mjs).

After the first online visit, the public app shell can reopen from its service-worker cache. An open signed-in session can continue to display previously loaded data. Text messages and new text-only posts can be queued locally (up to 24 items per account). Pending items are explicitly marked **not delivered**; the app retries when the network returns and MeetMe is open, using the same item ID to prevent duplicates. Private outgoing text is stored on the device until confirmation, removal or sign-out; received content and session tokens are not added to the offline cache. Photos, videos, songs, stories and calls still need an internet connection. The Lite feed renders eight cards per initial batch on devices reporting 2 GB RAM or a slow connection.

The automated checks cover simulated offline/reconnect, account scoping, duplicate prevention and the 2 GB memory hint. Actual 2 GB Android phone performance and delivery to a real second account have not yet been verified.

## Privacy, account deletion and moderation

- [Privacy policy](https://meetme-community.pages.dev/privacy/)
- [Terms and community rules](https://meetme-community.pages.dev/community-guidelines/)
- [Request account deletion](https://meetme-community.pages.dev/delete-account/)
- Public support and safety contact: srivastavayogesh424@gmail.com.

Members can acknowledge current terms, report posts, members and messages, or submit privacy, child-safety and account-deletion requests. The request records are protected by RLS; ordinary members see only their own requests and the designated owner has a restricted review queue. An account deletion request is manually verified and processed; submitting a request does not instantly delete an account. See [operator runbook](push/RELEASE-SAFETY.md) and [database migration](push/release-safety.sql). Real-device and live multi-account safety tests remain release gates.

## Run locally

With Git and Python 3 installed, run the following commands.

```bash
git clone https://github.com/Yogesh-dev02/MeetMe.git
cd MeetMe
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost on port 8000](http://127.0.0.1:8000/) in your browser.

---

[Yogesh Srivastava](https://github.com/Yogesh-dev02) · [Portfolio](https://yogesh-dev02.github.io/Portfolio/)
