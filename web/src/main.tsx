import {render} from "preact";
import {App} from "./App";
import "./kit/tokens.css";
import "./kit/fonts-ha.css";
import "./kit/base.css";
import "./style.css";
import {setDefaultPage} from "./kit/route";
import {initTheme} from "./kit/theme";

const {embedded} = initTheme("c4s.theme");
setDefaultPage("devices");
render(<App embedded={embedded} />, document.getElementById("app") as HTMLElement);
