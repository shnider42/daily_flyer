import {createRoot} from 'react-dom/client';
import Herewith from './herewith';
import './globals.css';
import './display.css';
createRoot(document.getElementById("root")!).render(<Herewith/>);

import {prepareWorker} from "./push";
if(isSecureContext&&"serviceWorker" in navigator)void prepareWorker().catch(()=>{});
