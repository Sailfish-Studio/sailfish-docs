# URL Parameters


:::note
## Only "hidden" URL parameters are listed here {#only-hidden-url-parameters-are-listed-here}
Sailfish will automatically store settings such as turbo mode, 60 FPS, high quality pen, etc. in the URL, but some advanced options still need to be manually applied. This page only documents these advanced options.
:::


## Username {#username}

The `username` option controls the value of the username block.

https://sailfish-studio.pages.dev/443603478?username=ExampleUsername

## Cloud host {#cloud_host}

The `cloud_host` option lets you change the cloud variable server that Sailfish will connect to, for example:

https://sailfish-studio.pages.dev/12785898?cloud_host=wss://sailfish-cloud.pages.dev

Inclusion of `ws://` or `wss://` is optional but recommended. `wss://sailfish-cloud.pages.dev` is the default cloud data server used by Sailfish, so this example doesn't actually change anything. Insecure ws:// servers may not work because Sailfish uses HTTPS.

It is not possible to use this to connect to Scratch's cloud variable server as it requires account credentials which Sailfish can't support.

## Custom extensions {#extension}

The `extension` option loads a custom extension from a URL. See [Custom Extensions](/development/custom-extensions).

<!-- Commented due to possible removal -->
<!--
## `scale` {#scale}

Controls the maximum relative scale of the player when in fullscreen mode.

https://sailfish-studio.pages.dev/fullscreen?scale=2
-->

## Disable compiler {#nocompile}

The `nocompile` option turns off [the compiler](/how). This makes scripts run as slow as in regular Scratch, but allows live script editing. See the related addon "Disable compiler in editor" if you want to use this automatically in the editor.

https://sailfish-studio.pages.dev/?nocompile

## Project URL {#project_url}

The `project_url` option tells Sailfish to download project data from an arbitrary URL. Do not use together with a regular project ID.

https://sailfish-studio.pages.dev/?project_url=packager.sailfish.studio/example.sb3

https:// is implied if you don't include a protocol. http:// URLs generally will not work for security reasons. Note that the URL needs to be a direct download and must support CORS (`Access-Control-Allow-Origin: *`). [GitHub Pages](https://pages.github.com/) will do this automatically and is known to work well.

## Project title {#project_title}

The `project_title` option tells Sailfish what to name the project. Works with `project_url`. Do not use together with a project loaded from Scratch.

https://sailfish-studio.pages.dev/editor?project_title=It+just+works!
