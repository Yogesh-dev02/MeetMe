# Meet Me Community — Social App by Yogesh Srivastava

[Project overview, setup and Android guide](https://yogesh-dev02.github.io/Portfolio/projects/meetme-community/)

[Web app](https://meetme-community.pages.dev/) · [Android source](https://github.com/Yogesh-dev02/MeetMe/tree/meet-me-android) · [Android test APK (internal v1.2)](./Meet-Me-1.3.apk)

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

The app checks [release.json](./release.json) on launch, when returning to the foreground and while open. It only offers an Android update when the published versionCode exceeds the installed version. The current file points to the existing test APK (internal 1.2/versionCode 4 despite its historic filename). Do not change it until the signed upgrade APK is uploaded and verified on the live site.

The Android 1.4 release candidate builds successfully in GitHub Actions (debug APK and unsigned AAB). Firebase project creation is pending; native closed-app push, release signing and physical-device tests are not yet complete. It includes an improved photo capture/save/post flow, native Firebase notification integration, and memory-saving rendering. It is not an installed or verified store release. See [push setup](push/README.md) for native notification configuration and [Android source](https://github.com/Yogesh-dev02/MeetMe/tree/meet-me-android) for build/release checks.

## Run locally

With Git and Python 3 installed, run the following commands.

```bash
git clone https://github.com/Yogesh-dev02/MeetMe.git
cd MeetMe
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost on port 8000](http://127.0.0.1:8000/) in your browser.

---

[Yogesh Srivastava](https://github.com/Yogesh-dev02) · [Portfolio](https://yogesh-dev02.github.io/)
