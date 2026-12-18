// Source coordinates use the same 264-column sampling window around each actor.
// Each scene keeps the same top, baseline, and corner radius around its authored area.
// Hour readouts follow the world with the windows, doors and wall panels.
const ClockMount=[
    [109,14,0xb5ce,0x6b29],[116,25,0x9514,0x4a8c],[119,17,0x9d11,0x536e],
    [114,22,0xe64e,0x924a],[111,17,0xcdb0,0x8aec],[110,16,0xb54f,0x7c0e],
    [114,15,0xe5ad,0x9b6a],[118,21,0x9491,0x5ad0],[107,19,0xbe15,0x7b91],
    [170,103,0xadae,0x73ac]
];
const DeskProps=[
    // Breakfast window, table and the warm wall clock.
    {sides:[26,236], front:[{x:108,y:114,w:96,h:4}], guest:[101,112]},
    // Carriage window, hand straps, seat rail, door jamb and book.
    {sides:[27,241], front:[{x:77,y:128,w:95,h:4}], guest:[174,124]},
    // Office mullions, desk monitors and plant.
    {sides:[53,230], front:[{x:59,y:123,w:150,h:3}], guest:[202,105]},
    // Cafe window, pendant, service opening and tiled floor.
    {sides:[52,231], guest:[194,122]},
    // Drawing board, easel, paint and the edge of the studio window.
    {sides:[29,235], front:[{x:58,y:121,w:144,h:4}], guest:[184,116]},
    // Review wall, proofs and the cool light of the studio.
    {sides:[14,223], front:[{x:35,y:121,w:149,h:4}], guest:[74,114]},
    // Closing-light window and the corner of the workbench.
    {sides:[52,232], front:[{x:54,y:122,w:103,h:4}], guest:[176,118]},
    // Evening service. The book and bookmark stay in the actor's hands.
    {sides:[17,226], front:[{x:79,y:130,w:96,h:3}], guest:[178,125]},
    // Framed print, sofa, reading lamp and a small piece of the original side table.
    {sides:[53,235], front:[{x:101,y:132,w:91,h:3}],
        extra:[{x:68,y:112,w:26,h:7,sourceX:-68},{x:82,y:119,w:6,h:23,sourceX:-68}], guest:[196,94]},
    // The floor cushion under the starry ceiling.
    {sides:[52,233]}
];
