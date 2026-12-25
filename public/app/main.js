// ══════════════════════════════════════════
//  Digital Exhibition Faith — module manifest
// ══════════════════════════════════════════
// Loads the core runtime, then every exhibition module (each self-registers via
// core.registerExhibit), then starts the render loop. To ADD a new exhibition:
// create js/exhibits/<name>.js and add one import line below — nothing else here
// or in core.js needs to change.
import { start } from './core.js';

// Two alternative looks for the hall — inert unless the page is loaded with ?look=raw or ?look=hours.
import './world/raw.js';
import './world/hours.js';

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

start();
