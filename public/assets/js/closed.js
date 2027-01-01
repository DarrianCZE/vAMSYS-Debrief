// What pilots see while Debrief is closed. Until the staff console exists, it always is.
import { createContext } from './context.js';
import { applyPalette } from './palette.js';
import { pageData } from './dom.js';
import { closedScreen } from './screens.js';

const data = pageData();
const ctx = createContext(data);
applyPalette(document.documentElement, ctx.colours);
document.getElementById('app').append(closedScreen(ctx, { landed: false }).element);
