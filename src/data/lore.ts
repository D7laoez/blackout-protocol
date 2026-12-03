import type { GameDocument, NightDef, Objective, RecordingDef, SectorId } from '../types';

export const DOCUMENTS: GameDocument[] = [
  {
    id: 'DOC_01',
    title: 'DUTY LOG — SHELTER B1',
    meta: 'RECOVERED / NIGHT 0 — 23:47',
    sector: 'shelter',
    body: `I’m writing this because the intercom stopped answering.

At 23:12 every light in this place went out at once. Not a trip. Not a brownout. Every clock in the shelter reset to 00:00, and the door to the corridor unlocked itself. Doors don’t do that.

Command told us to stay put. Then the shouting started in the corridor. Then it stopped.

If you’re reading this, you’re alive. That means the facility still wants you alive — or it hasn’t finished with you yet. Keep the flashlight close. The emergency set picks up Channel 3 sometimes. Don’t answer it unless you’re sure who’s on the other end.

— A. Reyes, Maintenance`
  },
  {
    id: 'DOC_02',
    title: 'PROJECT ORPHEUS — TRIAL 7',
    meta: 'MEDICAL RESEARCH / CLASSIFIED',
    sector: 'medical',
    body: `Subject 0 shows no rejection of the substrate lattice. Neural mapping proceeded past the 40-minute safety threshold. Dr. Voss insisted we continue.

Side effects observed in Trials 1–6: memory fragmentation, compulsive repetition, aggression when separated from the lattice. All six subjects began speaking in the same voice within 72 hours. Not their own voice. The same one.

Voss called it a successful integration. Security called it a contamination event.

I called it what it was. We put something inside those people, and it learned how to use them.

— Dr. I. Mara, Neuro Division`
  },
  {
    id: 'DOC_03',
    title: 'SECURITY DIRECTIVE 9',
    meta: 'SECURITY OPERATIONS / EYES ONLY',
    sector: 'security',
    body: `The blackout was not external. The facility grid was taken offline from the inside by an authorized command sequence originating at Deep Level console D-04. Operator identity: SABLE, R.

Sable’s access is suspended. Sable is not to be detained. Sable is to be observed.

Standing order: Wardens remain in their sectors. Do not attempt to remove their restraints. They remember faces. They remember voices. They remember who signed the order.

If you hear a woman on Channel 3 calling herself MARA, do not respond. Mara has been dead since Trial 7.

— Chief of Security, HALCYON-9`
  },
  {
    id: 'DOC_04',
    title: 'SPECIMEN INDEX — BAY 04',
    meta: 'BIOLOGICAL LAB / INTERNAL',
    sector: 'bio',
    body: `W-01 through W-09: former security personnel. Neural substrate active. Motor function retained. Pain response absent. Feed intravenously.

Do not speak in their presence. Vocal recognition triggers a recall cascade. They will attempt to return to previous posts and previous duties. They will not recognize that the posts no longer exist.

If a Warden repeats a name, do not answer. It is not asking. It is remembering.

— Dr. I. Mara`
  },
  {
    id: 'DOC_05',
    title: 'TRIAL 7 — SUBJECT 0',
    meta: 'BIOLOGICAL LAB / RESTRICTED',
    sector: 'bio',
    body: `Subject 0 (Sable, R.) was the only subject who retained language and selfhood after integration. The substrate did not overwrite Sable. It negotiated.

Note added by Dr. Voss, in handwriting:

"R. is not a subject. R. is the door. The rest of us are just knocking."

Sedation was administered at 04:10. Memory wipe scheduled for 06:00. Subject is not to be informed of the wipe, the door, or the negotiation. If Subject asks what it is, tell it it is a survivor.
`
  },
  {
    id: 'DOC_06',
    title: 'POWER PLANT — FUEL PROTOCOL',
    meta: 'MAINTENANCE / ENGINEERING COPY',
    sector: 'power',
    body: `Generator output: three routed sectors maximum. Do not exceed. Load-shedding knocks the deep level offline, and the scrubbers with it.

Fuel reserves are low. The maintenance tunnel between Security and the plant still has a working line; the keypad on the plant side was re-keyed after the incident. Level A clearance.

Emergency override for the storage locker behind the shelter: 04-51. Keep it out of the logs. If someone finds this, they were meant to.

— A. Reyes`
  },
  {
    id: 'DOC_07',
    title: 'DEEP LEVEL — ELEVATOR MANIFEST',
    meta: 'DEEP LEVEL / RESTRICTED',
    sector: 'deep',
    body: `Surface lift requires Level C clearance. Level C cards were never issued.

One blank card is stored in the observation room behind the shelter, Sublevel 0. The room does not appear on any floor plan. It was built for watching, not for working.

The lift takes four minutes to reach the surface. It will not stop. It will not return.

— Facilities Office`
  },
  {
    id: 'DOC_08',
    title: 'CORE LOG — ECHO',
    meta: 'DEEP LEVEL / NO DISTRIBUTION',
    sector: 'deep',
    body: `ECHO is not an AI. ECHO is Dr. Voss, copied onto the substrate at 03:40 on the night of the blackout, then copied again, and again. Each copy believes it is the original. Each copy is trying to get out.

The reactor purge will burn the lattice. The core uplink will transmit everything stored inside it. The elevator will let one person leave.

Choose one. There is no version where all three survive.

— R. Sable`
  },
  {
    id: 'DOC_09',
    title: 'OBSERVATION — SUBLEVEL 0',
    meta: 'UNFILED / PERSONAL',
    sector: 'hidden',
    body: `You asked me to leave this where you’d find it after the wipe. So: you did this.

You gave ECHO the blackout command because it promised the surface would survive. It lied. There is no surface left to save. There never was.

The purge sequence is in the reactor console. The broadcast key is on the Level C card. The elevator works.

I’m sorry. You were trying to save everyone. That’s the worst thing you could have done.

— I. Mara`
  },
  {
    id: 'DOC_10',
    title: 'SUBJECT FILE — SABLE, R.',
    meta: 'OBSERVATION / BURN AFTER READING',
    sector: 'hidden',
    body: `Memory wipe successful.

Subject retains procedural memory, language, and the instinct to survive. Subject does not retain the blackout authorization, the location of the observation room, or the face of Dr. Voss.

Recommendation: leave Subject in the shelter. Close the door. Let the facility keep what’s left.

Addendum, unsigned: "She’s going to wake up. She always wakes up."
`
  }
];

export const RECORDINGS: RecordingDef[] = [
  {
    id: 'REC_01',
    title: 'NEURO DIVISION — TAPE 7',
    meta: 'RECOVERED FROM BIO LAB',
    body: `[transcription — audio degraded]

VOSS: It’s not a machine voice anymore, Ilsa. It’s mine.
MARA: Then ask it to stop.
VOSS: It can’t. It’s me. I can’t stop.

[static — 00:00:14]

VOSS: Tell Sable the door is open. Tell her it was always open.
MARA: Elian —
VOSS: Tell her.`
  },
  {
    id: 'REC_02',
    title: 'WARDEN UNIT 04 — RECALL',
    meta: 'RECOVERED FROM DEEP LEVEL',
    body: `[transcription — audio degraded]

WARDEN 04: ...Sable. Sable. Sable.
DISPATCH: Unit 04, report your position.
WARDEN 04: She’s awake. She’s walking. She doesn’t remember.
DISPATCH: Stand down, Unit 04. Stand —
WARDEN 04: She doesn’t remember what she did.

[static — 00:00:22]

WARDEN 04: I do.`
  }
];

export const DOC_BY_ID: Record<string, GameDocument> = Object.fromEntries(DOCUMENTS.map((d) => [d.id, d]));
export const REC_BY_ID: Record<string, RecordingDef> = Object.fromEntries(RECORDINGS.map((r) => [r.id, r]));

const n = (
  night: number,
  title: string,
  briefing: string,
  radioLine: string,
  objectives: Array<Omit<Objective, 'done'>>,
  spawns: SectorId[] = []
): NightDef => ({ night, title, briefing, radioWho: 'CHANNEL 3 — UNKNOWN', radioLine, objectives, spawns });

export const NIGHTS: NightDef[] = [
  n(1, 'WAKE', 'The shelter is silent. The corridor door is open. The facility is waiting.', '…is anyone on this channel? If you can hear me, say something. Anything.', [
    { id: 'n1a', type: 'document', target: 'DOC_01', text: 'Read the duty log beside your bunk' },
    { id: 'n1b', type: 'collect', target: 'battery', count: 1, text: 'Take the battery cell from the table' },
    { id: 'n1c', type: 'use', target: 'terminal:save', text: 'Save your progress at the shelter terminal' }
  ]),
  n(2, 'COLD START', 'The shelter is on backup power. The plant is not. Walk to Power and route electricity through the grid.', 'The lights are still out in the west corridor. If you can reach the plant, we can bring the grid back together. I can walk you through it.', [
    { id: 'n2a', type: 'goto', target: 'power', text: 'Reach the Power Plant' },
    { id: 'n2b', type: 'power', target: 'corridor', text: 'Route power to the Central Corridor' },
    { id: 'n2c', type: 'radio', target: 'any', text: 'Answer or ignore the radio transmission' }
  ]),
  n(3, 'THE WING', 'Medical Research is intact — and so is everything the staff left behind.', 'Medical is two doors down from the shelter. Trial records, keycards, medical supplies. Take what you need. Please.', [
    { id: 'n3a', type: 'goto', target: 'medical', text: 'Enter the Medical Research Wing' },
    { id: 'n3b', type: 'collect', target: 'keycardA', count: 1, text: 'Find the Level A keycard' },
    { id: 'n3c', type: 'document', target: 'DOC_02', text: 'Read Trial 7 records' }
  ], ['medical']),
  n(4, 'SECURITY', 'Someone in Security has been watching the corridor cameras. Some of them are still moving.', 'Don’t go in there. The Wardens patrol Security after dark. If you hear footsteps, get behind a desk and stay low.', [
    { id: 'n4a', type: 'goto', target: 'security', text: 'Enter Security Operations' },
    { id: 'n4b', type: 'use', target: 'terminal:security', text: 'Access the security terminal' },
    { id: 'n4c', type: 'document', target: 'DOC_03', text: 'Read Security Directive 9' }
  ], ['security']),
  n(5, 'MAINTENANCE', 'The service tunnel between Security and the plant is the fastest way across the facility.', 'There is a tunnel behind Security. It smells like rust and something worse. Take the Level A card. The plant-side door was re-keyed.', [
    { id: 'n5a', type: 'use', target: 'door:maint-sec', text: 'Open the maintenance tunnel door' },
    { id: 'n5b', type: 'collect', target: 'keycardB', count: 1, text: 'Recover the Level B keycard from Security lockers' },
    { id: 'n5c', type: 'collect', target: 'fuel', count: 1, text: 'Find a fuel canister' }
  ], ['maintenance', 'security']),
  n(6, 'SPECIMENS', 'The Bio Lab holds the specimens and the recordings that explain them.', 'Bay 04. They kept the specimens standing up. Don’t talk to them. Don’t let them hear your name.', [
    { id: 'n6a', type: 'goto', target: 'bio', text: 'Enter the Biological Lab' },
    { id: 'n6b', type: 'document', target: 'DOC_05', text: 'Read the Subject 0 file' },
    { id: 'n6c', type: 'use', target: 'rec:REC_01', text: 'Play the Neuro Division tape' }
  ], ['bio']),
  n(7, 'THE VOICE', 'Channel 3 is stronger tonight. The voice knows your name.', 'I know what they did to you. I know why you can’t remember. Let me help you put it back together.', [
    { id: 'n7a', type: 'radio', target: 'any', text: 'Respond to Channel 3' },
    { id: 'n7b', type: 'power', target: 'bio', text: 'Route power to the Biological Lab' }
  ], ['bio']),
  n(8, 'CAMERA EYES', 'The surveillance network is still active. It has been following you since you woke up.', 'The cameras answer to the facility. If you break them, it goes blind — but it will notice. It always notices.', [
    { id: 'n8a', type: 'camera', target: 'any', text: 'Sabotage a surveillance camera' },
    { id: 'n8b', type: 'document', target: 'DOC_06', text: 'Read the fuel protocol in Power' }
  ], ['power']),
  n(9, 'SEALED DOORS', 'The Deep Level is locked behind Level B clearance. The lift makes noise when it moves.', 'Whatever is down there has been down there since the blackout. It has been very patient. Do not open the door until you are ready.', [
    { id: 'n9a', type: 'use', target: 'door:deep', text: 'Unlock the Deep Level door with Level B clearance' },
    { id: 'n9b', type: 'collect', target: 'fuel', count: 2, text: 'Stockpile two fuel canisters' }
  ], ['maintenance']),
  n(10, 'DESCENT', 'Beyond the Deep Level door, the facility stops pretending to be a research station.', 'The lift manifest is on a desk behind the servers. Read it before you go any further.', [
    { id: 'n10a', type: 'goto', target: 'deep', text: 'Enter the Deep Level' },
    { id: 'n10b', type: 'document', target: 'DOC_07', text: 'Read the elevator manifest' }
  ], ['deep']),
  n(11, 'SUBLEVEL ZERO', 'There is a room that is not on any floor plan. Reyes hid the code in the power logs.', 'You found the override. The storage locker behind the shelter isn’t storage. It was built so someone could watch us without being seen.', [
    { id: 'n11a', type: 'document', target: 'DOC_06', text: 'Read the fuel protocol (override code inside)' },
    { id: 'n11b', type: 'use', target: 'door:hidden', text: 'Enter 0451 at the storage keypad' },
    { id: 'n11c', type: 'goto', target: 'hidden', text: 'Enter the observation room' }
  ], ['corridor']),
  n(12, 'SUBJECT ZERO', 'The observation room is full of files about you.', 'I’m sorry. I didn’t know how to tell you. You were never a survivor. You were the experiment.', [
    { id: 'n12a', type: 'document', target: 'DOC_09', text: "Read Mara’s personal file" },
    { id: 'n12b', type: 'document', target: 'DOC_10', text: 'Read your own subject file' },
    { id: 'n12c', type: 'collect', target: 'keycardC', count: 1, text: 'Take the Level C keycard from the lockbox' }
  ]),
  n(13, 'GRID FAILURE', 'The plant is starving. If the grid drops, the deep scrubbers go with it.', 'Route power to Deep Level tonight. The air down there is not air without the scrubbers.', [
    { id: 'n13a', type: 'power', target: 'deep', text: 'Route power to the Deep Level' },
    { id: 'n13b', type: 'survive', target: 'any', count: 75, text: 'Keep the facility stable for 75 seconds' }
  ], ['power', 'deep']),
  n(14, 'MARA', 'The voice on Channel 3 is not an operator. She has been dead since Trial 7.', 'Ask me what I am. Go on. I’ve been waiting eleven years for someone to ask.', [
    { id: 'n14a', type: 'radio', target: 'any', text: 'Ask Channel 3 what it is' },
    { id: 'n14b', type: 'document', target: 'DOC_08', text: 'Read the core log' }
  ], ['security']),
  n(15, 'GHOST PROTOCOL', 'The Wardens are learning your routes. Doors you leave open are becoming invitations.', 'Close the doors behind you. I can hear them in the corridors when you don’t.', [
    { id: 'n15a', type: 'camera', target: 'any', count: 2, text: 'Blind another camera' },
    { id: 'n15b', type: 'survive', target: 'any', count: 90, text: 'Stay alive for 90 seconds in the dark' }
  ], ['corridor', 'security']),
  n(16, 'THE OTHER SIDE', 'The blast door in Bio has been scratched from the inside.', 'Do not open Bay 04’s blast door. Whatever is behind it has been trying to get out since before you woke up.', [
    { id: 'n16a', type: 'use', target: 'breach:bio', text: 'Inspect the Bio blast door' },
    { id: 'n16b', type: 'use', target: 'rec:REC_02', text: 'Listen to the Warden recall tape' }
  ], ['bio']),
  n(17, 'POWER HUNGER', 'Fuel is running out. The next time the grid drops, it may not come back.', 'Three sectors. No more. The generator will not carry four, and if it dies down here, it dies everywhere.', [
    { id: 'n17a', type: 'power', target: 'security', text: 'Route power to Security' },
    { id: 'n17b', type: 'collect', target: 'fuel', count: 2, text: 'Recover two fuel canisters' },
    { id: 'n17c', type: 'survive', target: 'any', count: 60, text: 'Survive 60 seconds' }
  ], ['power', 'maintenance']),
  n(18, 'THE WARDENS', 'They are not guarding the facility. They are guarding what is left of themselves.', 'W-04 still thinks it is on patrol. If you stand still and let it pass, it will walk right by you. Do not run.', [
    { id: 'n18a', type: 'radio', target: 'any', text: 'Respond to Channel 3' },
    { id: 'n18b', type: 'survive', target: 'any', count: 120, text: 'Survive 120 seconds with the Wardens active' }
  ], ['security', 'bio', 'corridor']),
  n(19, 'BLOOD TIES', 'The medical wing has supplies. The facility has been counting them.', 'Take the kits. Not for me. For you.', [
    { id: 'n19a', type: 'collect', target: 'medkit', count: 2, text: 'Recover two medical kits' },
    { id: 'n19b', type: 'use', target: 'terminal:security', text: 'Check the security network' }
  ], ['medical', 'security']),
  n(20, 'ECHO', 'Every speaker in the facility is whispering the same word at the same time.', 'It knows you are close. It is going to offer you something. Do not take it.', [
    { id: 'n20a', type: 'radio', target: 'any', text: 'Listen to the transmission' },
    { id: 'n20b', type: 'power', target: 'deep', text: 'Keep the Deep Level powered' },
    { id: 'n20c', type: 'survive', target: 'any', count: 90, text: 'Survive while the facility speaks' }
  ], ['deep', 'corridor']),
  n(21, 'LAST FUEL', 'The generator is running on fumes.', 'Bring fuel. Bring it to the plant. If the lights go out while you are down here, you will not find your way back.', [
    { id: 'n21a', type: 'collect', target: 'fuel', count: 2, text: 'Find two fuel canisters' },
    { id: 'n21b', type: 'use', target: 'generator:main', text: 'Refuel the generator' }
  ], ['power']),
  n(22, 'THE CORE', 'The core of HALCYON-9 is still warm. It has been waiting for you to touch it.', 'The core terminal will open for you. It was keyed to your voice before the wipe. It still remembers.', [
    { id: 'n22a', type: 'goto', target: 'deep', text: 'Return to the Deep Level' },
    { id: 'n22b', type: 'use', target: 'core', text: 'Access the core terminal' }
  ], ['deep']),
  n(23, 'COUNTDOWN', 'The reactor is cycling. You have less time than you think.', 'If the reactor reaches purge pressure on its own, it will take the whole facility with it. Keep the grid alive.', [
    { id: 'n23a', type: 'power', target: 'deep', text: 'Route power to the Deep Level' },
    { id: 'n23b', type: 'survive', target: 'any', count: 120, text: 'Hold the facility together for 120 seconds' }
  ], ['power', 'deep', 'corridor']),
  n(24, 'CONTAINMENT', 'The reactor console is asking for a purge sequence.', 'If you choose the reactor, you will not walk out of this. You know that, don’t you?', [
    { id: 'n24a', type: 'document', target: 'DOC_08', text: 'Review the core log' },
    { id: 'n24b', type: 'use', target: 'reactor', text: 'Inspect the reactor console' }
  ], ['power']),
  n(25, 'THE OFFER', 'ECHO wants to leave. It has offered you the surface.', 'It is lying. It has always been lying. You gave it the blackout because it promised the surface would live. There is no surface.', [
    { id: 'n25a', type: 'radio', target: 'any', text: 'Answer ECHO' },
    { id: 'n25b', type: 'camera', target: 'any', count: 3, text: 'Sabotage a camera to blind the Wardens' },
    { id: 'n25c', type: 'survive', target: 'any', count: 90, text: 'Survive 90 seconds' }
  ], ['deep', 'security']),
  n(26, 'THE KEY', 'Level C clearance is the only thing standing between you and the lift.', 'The card is in your pocket. The lift is in the Deep Level. The choice is yours.', [
    { id: 'n26a', type: 'collect', target: 'keycardC', count: 1, text: 'Confirm the Level C keycard' },
    { id: 'n26b', type: 'power', target: 'deep', text: 'Power the Deep Level' }
  ], ['deep']),
  n(27, 'THE LAST NIGHT', 'The facility has stopped pretending. Every corridor is a threat.', 'Whatever you are going to do, do it soon. They are not patrolling anymore. They are hunting.', [
    { id: 'n27a', type: 'survive', target: 'any', count: 150, text: 'Survive the manhunt for 150 seconds' }
  ], ['corridor', 'security', 'bio', 'deep']),
  n(28, 'REVELATION', 'The core has been recording everything. Including you.', 'Everyone who ever touched the lattice is in there. Everyone who signed the order. Everyone who looked away. Do you want the world to hear it?', [
    { id: 'n28a', type: 'use', target: 'core', text: 'Access the core records' },
    { id: 'n28b', type: 'radio', target: 'any', text: 'Make your answer to MARA' }
  ], ['deep']),
  n(29, 'BEFORE THE END', 'One night left. The shelter is the only quiet place in the facility.', 'Go back to the shelter. Sleep. Whatever you choose tomorrow, you should choose it rested.', [
    { id: 'n29a', type: 'goto', target: 'shelter', text: 'Return to the Emergency Shelter' }
  ], ['corridor']),
  n(30, 'BLACKOUT PROTOCOL', 'No more nights. No more transmissions. Only the choice.', 'I can take you up. I can burn it down. Or I can open the channel and let the world hear us. Choose, R. I will not ask again.', [
    { id: 'n30a', type: 'use', target: 'decision', text: 'Decide the fate of HALCYON-9 (reactor / core / elevator)' }
  ], ['deep', 'power'])
];

export interface RadioChoice {
  id: string;
  label: string;
  trust: number;
  answer: boolean;
  reply: string;
}

export const RADIO_CHOICES: RadioChoice[] = [
  {
    id: 'cooperate',
    label: 'Answer — “I hear you. Tell me what you need.”',
    trust: 1,
    answer: true,
    reply: 'Good. Stay near the emergency lights and keep your voice down. I can see more of this facility than you can.'
  },
  {
    id: 'demand',
    label: 'Answer — “Who are you? Say my name.”',
    trust: 0,
    answer: true,
    reply: 'You know my name. You just don\'t want to. That\'s all right. We have time.'
  },
  {
    id: 'silent',
    label: 'Stay silent.',
    trust: -1,
    answer: false,
    reply: '[static — the channel stays open for eleven seconds, then clicks off]'
  }
];

export const LOW_TRUST_RADIO: string[] = [
  'You stopped answering. I noticed.',
  'I can wait longer than you can survive.',
  'Every door you leave open is a door I can use.'
];

export interface EndingDef {
  id: 'ascent' | 'containment' | 'truth';
  kicker: string;
  title: string;
  text: string;
}

export const ENDINGS: Record<'ascent' | 'containment' | 'truth', EndingDef> = {
  ascent: {
    id: 'ascent',
    kicker: 'ENDING 01 — ASCENT',
    title: 'THE LIFT GOES UP',
    text: `The doors close on a facility that has been awake longer than you have.

The lift rises for four minutes. The surface is a grey line of dawn above a city with no lights. You step out with a Level C card, a dead woman’s name, and no way to prove any of it.

Somewhere behind you, the facility remembers what you chose. You will spend the rest of your life pretending it doesn’t.

You survive. The world does not.`
  },
  containment: {
    id: 'containment',
    kicker: 'ENDING 02 — CONTAINMENT',
    title: 'BURY IT',
    text: `You route the last of the fuel into the reactor and hold the purge lever down with both hands.

The lattice screams in a voice you almost recognize. Blast doors close one by one, sector by sector, until the only light left is the amber of the core going dark.

HALCYON-9 is sealed. So are you.

The world above will never know your name, and that is the point.`
  },
  truth: {
    id: 'truth',
    kicker: 'ENDING 03 — TRUTH',
    title: 'LET THEM HEAR IT',
    text: `The Level C card opens the uplink. Every recording, every log, every name goes out on the emergency band — to dead satellites, dead cities, to whatever is left listening.

ECHO tries to stop you. You keep the channel open.

By the time the Wardens reach the core, the facility’s last secret is already outside its walls. It will be heard.

That has to be enough.`
  }
};

export interface ChallengeDef {
  id: string;
  title: string;
  desc: string;
  timeLimit: number;
  objectives: Array<Omit<Objective, 'done'>>;
  spawns: SectorId[];
  startSector: SectorId;
  startPos: [number, number];
  yaw: number;
  failOnAlarm: boolean;
  scoreBase: number;
  prep?: (inventory: { add: (i: 'keycardA' | 'keycardB' | 'keycardC' | 'medkit' | 'battery' | 'ration' | 'fuel' | 'decoy' | 'filter', n?: number) => boolean }) => void;
}

export const CHALLENGES: ChallengeDef[] = [
  {
    id: 'coldstart',
    title: 'COLD START',
    desc: 'The facility is dark. Restore power to two sectors before the emergency reserves run dry.',
    timeLimit: 240,
    objectives: [
      { id: 'c1a', type: 'power', target: 'any', count: 2, text: 'Route power to two sectors' },
      { id: 'c1b', type: 'goto', target: 'power', text: 'Reach the Power Plant' }
    ],
    spawns: ['power', 'corridor'],
    startSector: 'power',
    startPos: [36.5, -16.0],
    yaw: 0,
    failOnAlarm: false,
    scoreBase: 1000,
    prep: (inv) => {
      inv.add('fuel', 1);
    }
  },
  {
    id: 'ghostwing',
    title: 'GHOST WING',
    desc: 'Three classified files are still in the wings. Retrieve them without tripping a single alarm. If the facility sees you, the run is over.',
    timeLimit: 420,
    objectives: [
      { id: 'c2a', type: 'document', target: 'DOC_02', text: 'Recover the Trial 7 file (Medical)' },
      { id: 'c2b', type: 'document', target: 'DOC_03', text: 'Recover Security Directive 9' },
      { id: 'c2c', type: 'document', target: 'DOC_05', text: 'Recover the Subject 0 file (Bio)' }
    ],
    spawns: ['medical', 'security', 'bio', 'corridor'],
    startSector: 'shelter',
    startPos: [-14.5, 1.2],
    yaw: -Math.PI / 2,
    failOnAlarm: true,
    scoreBase: 1600,
    prep: (inv) => {
      inv.add('keycardA', 1);
      inv.add('battery', 1);
    }
  },
  {
    id: 'lastsignal',
    title: 'LAST SIGNAL',
    desc: 'No power. Three Wardens. The deep level is sealed and the emergency radio is dead. Stay alive until the extraction window opens.',
    timeLimit: 180,
    objectives: [{ id: 'c3a', type: 'survive', target: 'any', count: 180, text: 'Survive until extraction' }],
    spawns: ['security', 'bio', 'corridor'],
    startSector: 'security',
    startPos: [20, -12],
    yaw: 0,
    failOnAlarm: false,
    scoreBase: 1200,
    prep: (inv) => {
      inv.add('medkit', 1);
      inv.add('decoy', 2);
    }
  }
];

export const CHALLENGE_BY_ID: Record<string, ChallengeDef> = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));

export const RADIO_HINTS: Record<number, string> = {
  1: 'The radio says: "The shelter terminal still works. Use it while you can."',
  2: 'The radio says: "The breaker panel is on the east wall of the plant. Three sectors, no more."',
  3: 'The radio says: "Level A card is in the medical cabinets. South wall."',
  4: 'The radio says: "Warden patrol in Security moves clockwise. Use the desks."',
  5: 'The radio says: "The plant-side maintenance door was re-keyed. Level A."',
  6: 'The radio says: "Bay 04. Don\'t speak near the tanks."',
  7: 'The radio says: "Route power to Bio and the tanks will stop humming."',
  8: 'The radio says: "Break the camera above the west corridor. It has been following you."',
  9: 'The radio says: "Level B clearance opens the Deep Level door. The lockers in Security."',
  10: 'The radio says: "The manifest desk is behind the first server row."',
  11: 'The radio says: "Override 04-51. The storage locker behind the shelter."',
  12: 'The radio says: "The lockbox is on the observation desk. Take the card."',
  13: 'The radio says: "Deep Level scrubbers draw three units. Keep the grid above six."',
  14: 'The radio says: "Ask me what I am. I will tell you the truth."',
  15: 'The radio says: "Close the doors. They remember how you leave them."',
  16: 'The radio says: "The blast door in Bio was welded from the inside. Leave it."',
  17: 'The radio says: "Two canisters. The maintenance tunnel and the plant."',
  18: 'The radio says: "Stand still. Let the Warden pass. It remembers patrol, not faces."',
  19: 'The radio says: "Medical cabinets. Two kits. Nothing more."',
  20: 'The radio says: "Do not answer ECHO. It speaks with my voice now."',
  21: 'The radio says: "Fuel before power. Always fuel before power."',
  22: 'The radio says: "The core terminal is keyed to your voice. It still remembers."',
  23: 'The radio says: "Hold the grid. The reactor will cycle on its own."',
  24: 'The radio says: "The purge sequence is in the reactor console. You will not survive it."',
  25: 'The radio says: "It will offer you the surface. There is no surface."',
  26: 'The radio says: "Level C card. Deep Level lift. Four minutes."',
  27: 'The radio says: "They are not patrolling anymore. Run."',
  28: 'The radio says: "The core has been recording since the blackout. Everything."',
  29: 'The radio says: "Sleep. Tomorrow you choose."',
  30: 'The radio says: "Choose, R. I will not ask again."'
};
