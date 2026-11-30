import {render} from "preact";
import {App} from "./App";
import "./kit/tokens.css";
import "./kit/fonts-ha.css";
import "./kit/base.css";
import "./style.css";
import {setDefaultPage} from "./kit/route";
import {initTheme} from "./kit/theme";
import {PageError, watchErrors} from "./PageError";

const {embedded} = initTheme("c4s.theme");
setDefaultPage("devices");
watchErrors();
// App has a PageError around each page; this one is for the top bar and the banner, so the whole page is never blank
render(
    <PageError>
        <App embedded={embedded} />
    </PageError>,
    document.getElementById("app") as HTMLElement,
);
