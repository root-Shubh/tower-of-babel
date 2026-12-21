# Releasing

## Android (Google Play)

1. Signing key: `~/.android/release/towerofbabel.properties` (or the file named by `BABEL_SIGNING`)
   with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. **Back up the key and this file.**
2. Raise `versionCode` and `versionName` in `android/app/build.gradle` and `package.json`.
3. `npm run android:release`. The bundle is in `android/app/build/outputs/bundle/release/`.
4. In Play Console: create the app `com.rootshubh.towerofbabel`, enrol in Play App Signing, upload the
   bundle and use [store-listing.md](store-listing.md).

## iOS (App Store)

Needs an Apple Developer account and a Mac: open `ios/App/App.xcodeproj`, choose your team,
archive and upload.
