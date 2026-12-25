// ══════════════════════════════════════════
//  Digital Exhibition Faith — module manifest
// ══════════════════════════════════════════
// Loads the core runtime, then every exhibition module (each self-registers via
// core.registerExhibit), then starts the render loop. To ADD a new exhibition:
// create js/exhibits/<name>.js and add one import line below — nothing else here
// or in core.js needs to change.
import { start } from './core.js';

import './exhibits/alim-photographer.js';
import './exhibits/masjid-uncles.js';
import './exhibits/babajis-britain.js';
import './exhibits/outsaeda.js';
import './exhibits/jummah-aesthetics.js';
import './exhibits/vinyl-crate.js';
import './exhibits/crt-tv.js';
import './exhibits/mpc-2000.js';

// Doorways to the mosques: only the door itself loads now, the rest when someone walks up to it.
import './mosques/door.js';

// Scripted walkthrough — inert unless the page is loaded with ?tour=1 (see tour.js).
import './tour.js';

// Two other looks for the hall, ?look=raw and ?look=hours: nothing of them loads without the flag. A look that fails to load leaves the usual hall.
const look = new URLSearchParams(location.search).get('look');
if (look === 'raw' || look === 'hours') import(`./world/${look}.js`).catch(console.error).then(start);
else start();
