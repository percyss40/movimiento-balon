const storageKey = "movimiento-balon";
const dataVersion = 1;
// Temporada que muestra la página por defecto. Cada partido pertenece a la temporada del año de su fecha.
const currentSeason = "2027";
const supabaseConfig = {
  url: "https://iwimqdsdeitmptrbqpzm.supabase.co",
  key: "sb_publishable_NMG86Tzb1tqVVLcj011F0w_WVgqZCfM"
};
let supabaseClient = null;
// Modo prueba: ?prueba en la dirección. Nada se guarda en los datos reales. Ver prueba.js.
const MB_TEST = new URLSearchParams(location.search).has("prueba");
function blockWritesInTest(client) {
  const from = client.from.bind(client);
  const fake = { eq() { return fake; }, select() { return fake; }, then(ok, bad) { return Promise.resolve({ data: null, error: null }).then(ok, bad); } };
  client.from = (table) => {
    const query = from(table);
    for (const m of ["insert", "upsert", "update", "delete"]) query[m] = () => fake;
    return query;
  };
}
let currentUser = null;
const rosterNames = [
  "Cardozo, Manuel",
  "Memler, Sebastián",
  "Cortez, Joaquín",
  "Panozzo, Emiliano",
  "Pereyra, Gabriel",
  "Chino",
  "Conil, Nahuel",
  "Chesani, Luciano",
  "Geslao, Gastón",
  "Bustos, Franco",
  "Romero, Lucas",
  "Martínez, Alejandro",
  "Schneider, Agustín",
  "JP",
  "Yavorski, Javier",
  "Delpiano, Carlos",
  "Rodri",
  "Perez Lezcano, Francisco",
  "Fernandez, \"Harry\" Guillermo",
  "Boichuk, Franco",
  "Cabrera, Gabriel",
  "Chemes, Tomas",
  "Duarte, Lucas",
  "Zapana, Daniel"
];
const playerPhotoMap = {
  "player-boichuk-franco": "assets/players/boichuk-franco.png",
  "player-bustos-franco": "assets/players/bustos-franco.png",
  "player-cabrera-gabriel": "assets/players/cabrera-gabriel.png",
  "player-cardozo-manuel": "assets/players/cardozo-manuel.png",
  "player-chemes-tomas": "assets/players/chemes-tomas.png",
  "player-chesani-luciano": "assets/players/chesani-luciano.png",
  "player-chino": "assets/players/chino-v2.png",
  "player-conil-nahuel": "assets/players/conil-nahuel.png",
  "player-cortez-joaquin": "assets/players/cortez-joaquin.png",
  "player-delpiano-carlos": "assets/players/delpiano-carlos.png",
  "player-duarte-lucas": "assets/players/duarte-lucas.png",
  "player-fernandez-harry-guillermo": "assets/players/fernandez-harry-guillermo.png",
  "player-geslao-gaston": "assets/players/geslao-gaston.png",
  "player-jp": "assets/players/jp.png",
  "player-martinez-alejandro": "assets/players/martinez-alejandro.png",
  "player-memler-sebastian": "assets/players/memler-sebastian.png",
  "player-panozzo-emiliano": "assets/players/panozzo-emiliano.png",
  "player-pereyra-gabriel": "assets/players/pereyra-gabriel.png",
  "player-perez-lezcano-francisco": "assets/players/perez-lezcano-francisco.jpeg",
  "player-romero-lucas": "assets/players/romero-lucas.png",
  "player-schneider-agustin": "assets/players/schneider-agustin.png",
  "player-yavorski-javier": "assets/players/yavorski-javier.png",
  "player-zapana-daniel": "assets/players/zapana-daniel.jpeg"
};
const mvpNewsPhotoMap = {
  "player-perez-lezcano-francisco": "assets/mvp/perez-lezcano-francisco.png"
};

const mvpDefaultNewsText = {
  "player-perez-lezcano-francisco": "Fran se lleva el MVP tras lograr el batacazo en un gran partido en el que metió 5 goles e hizo ganar a \"la cara de la derrota\" en un partido que parecía desequilibrado a favor del equipo blanco."
};

const playerPhotoFocusMap = {
  "player-zapana-daniel": "center 34%"
};
const goalkeeperIds = [
  "player-zapana-daniel",
  "player-conil-nahuel"
];
const drawSpreadIds = new Set([
  "player-geslao-gaston",
  "player-cardozo-manuel",
  "player-panozzo-emiliano"
]);
const drawSeparatePairIds = new Set([
  "player-chesani-luciano",
  "player-delpiano-carlos"
]);
const removedPlayerIds = new Set([
  "player-perez-lezcano-nahuel",
  "player-kumagae-adriel",
  "player-sena-ian"
]);
const playerIdAliases = {
  "player-cabrera-gonzalo": "player-cabrera-gabriel"
};
const playerNameOverrides = {
  "player-cabrera-gabriel": "Cabrera Gonzalo"
};
const playerAttributeOverrides = {
  "player-cardozo-manuel": { overall: 80, pace: 88, shooting: 74, passing: 72, dribbling: 62, defense: 86, physical: 88 },
  "player-memler-sebastian": { overall: 82, pace: 76, shooting: 77, passing: 86, dribbling: 82, defense: 85, physical: 70 },
  "player-cortez-joaquin": { overall: 82, pace: 50, shooting: 87, passing: 92, dribbling: 72, defense: 71, physical: 67 },
  "player-panozzo-emiliano": { overall: 78, pace: 86, shooting: 72, passing: 70, dribbling: 83, defense: 80, physical: 69 },
  "player-pereyra-gabriel": { overall: 82, pace: 78, shooting: 87, passing: 84, dribbling: 84, defense: 76, physical: 70 },
  "player-chino": { overall: 88, pace: 80, shooting: 89, passing: 75, dribbling: 93, defense: 72, physical: 85 },
  "player-conil-nahuel": { overall: 81, pace: 81, shooting: 83, passing: 78, dribbling: 80, defense: 82, physical: 82 },
  "player-fernandez-harry-guillermo": { overall: 81, pace: 81, shooting: 83, passing: 78, dribbling: 80, defense: 82, physical: 82 },
  "player-zapana-daniel": { overall: 81, pace: 81, shooting: 83, passing: 78, dribbling: 80, defense: 82, physical: 82 },
  "player-chesani-luciano": { overall: 89, pace: 78, shooting: 80, passing: 88, dribbling: 80, defense: 91, physical: 90 },
  "player-geslao-gaston": { overall: 76, pace: 61, shooting: 56, passing: 72, dribbling: 62, defense: 87, physical: 91 },
  "player-bustos-franco": { overall: 86, pace: 84, shooting: 87, passing: 84, dribbling: 89, defense: 72, physical: 50 },
  "player-romero-lucas": { overall: 83, pace: 74, shooting: 86, passing: 79, dribbling: 75, defense: 80, physical: 84 },
  "player-martinez-alejandro": { overall: 80, pace: 75, shooting: 74, passing: 77, dribbling: 70, defense: 84, physical: 86 },
  "player-schneider-agustin": { overall: 90, pace: 90, shooting: 91, passing: 89, dribbling: 84, defense: 80, physical: 94 },
  "player-jp": { overall: 86, pace: 85, shooting: 83, passing: 80, dribbling: 82, defense: 75, physical: 88 },
  "player-yavorski-javier": { overall: 91, pace: 92, shooting: 91, passing: 86, dribbling: 88, defense: 80, physical: 87 },
  "player-delpiano-carlos": { overall: 87, pace: 80, shooting: 78, passing: 80, dribbling: 84, defense: 89, physical: 86 },
  "player-rodri": { overall: 75, pace: 86, shooting: 58, passing: 60, dribbling: 62, defense: 78, physical: 88 },
  "player-perez-lezcano-francisco": { overall: 88, pace: 81, shooting: 89, passing: 88, dribbling: 82, defense: 82, physical: 91 },
  "player-boichuk-franco": { overall: 82, pace: 64, shooting: 84, passing: 86, dribbling: 84, defense: 77, physical: 76 },
  "player-cabrera-gabriel": { overall: 75, pace: 62, shooting: 78, passing: 65, dribbling: 68, defense: 72, physical: 75 },
  "player-chemes-tomas": { overall: 82, pace: 64, shooting: 82, passing: 90, dribbling: 84, defense: 84, physical: 80 },
  "player-duarte-lucas": { overall: 70, pace: 30, shooting: 90, passing: 84, dribbling: 86, defense: 60, physical: 70 }
};
const defaultPlayerAliases = {
  "player-cardozo-manuel": ["manu", "manolo", "manuel"],
  "player-memler-sebastian": ["trifinger", "frifinger", "seba", "memler"],
  "player-cortez-joaquin": ["joa", "cortez", "joaquin", "cono"],
  "player-panozzo-emiliano": ["pano", "panozzo"],
  "player-pereyra-gabriel": ["micky"],
  "player-chino": ["oriental", "asiatico", "chino"],
  "player-conil-nahuel": ["nahue"],
  "player-chesani-luciano": ["lolo"],
  "player-geslao-gaston": ["gas"],
  "player-bustos-franco": ["mosqui"],
  "player-romero-lucas": ["pela"],
  "player-martinez-alejandro": ["ale"],
  "player-schneider-agustin": ["pola"],
  "player-jp": ["juan", "pablo", "martinez"],
  "player-yavorski-javier": ["yabier", "yavier", "javi"],
  "player-delpiano-carlos": ["carlos", "carlitos", "carlinhos"],
  "player-rodri": ["rodri"],
  "player-perez-lezcano-francisco": ["fran"],
  "player-fernandez-harry-guillermo": ["harry"],
  "player-boichuk-franco": ["franquito", "cm", "boichuk"],
  "player-cabrera-gabriel": ["picante", "el picante"],
  "player-chemes-tomas": ["tomi", "chemes"],
  "player-duarte-lucas": ["ld"],
  "player-zapana-daniel": ["zapa", "zapana"]
};
const galleryImages = Array.from({ length: 38 }, (_, index) => `assets/gallery/gallery-${String(index + 1).padStart(2, "0")}.jpeg`);
let gallerySlideIndex = 0;
let galleryTimer = null;
const importedMatches2025 = [
  {"id":"match-2025-03-02","date":"2025-03-02","venue":"Brown","teamA":["player-duarte-lucas","player-schneider-agustin","player-cardozo-manuel","player-perez-lezcano-nahuel","player-zapana-daniel","player-chemes-tomas","player-boichuk-franco"],"teamB":["player-bustos-franco","player-perez-lezcano-francisco","player-cortez-joaquin","player-panozzo-emiliano","player-conil-nahuel","player-pereyra-gabriel"],"scoreA":1,"scoreB":0,"scorers":["player-bustos-franco","player-chemes-tomas","player-chemes-tomas","player-cardozo-manuel","player-cardozo-manuel","player-cardozo-manuel","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-cortez-joaquin","player-schneider-agustin","player-schneider-agustin","player-schneider-agustin","player-schneider-agustin","player-pereyra-gabriel"],"assisters":[],"mvp":"player-perez-lezcano-francisco","comment":""},
  {"id":"match-2025-03-09","date":"2025-03-09","venue":"Brown","teamA":["player-martinez-alejandro","player-memler-sebastian","player-pereyra-gabriel","player-romero-lucas","player-perez-lezcano-nahuel","player-zapana-daniel","player-delpiano-carlos"],"teamB":["player-perez-lezcano-francisco","player-schneider-agustin","player-cortez-joaquin","player-panozzo-emiliano","player-conil-nahuel","player-chino","player-cardozo-manuel"],"scoreA":1,"scoreB":0,"scorers":["player-delpiano-carlos","player-cardozo-manuel","player-perez-lezcano-francisco","player-cortez-joaquin","player-schneider-agustin","player-schneider-agustin","player-chino","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"player-zapana-daniel","comment":""},
  {"id":"match-2025-03-16","date":"2025-03-16","venue":"Brown","teamA":["player-cardozo-manuel","player-cortez-joaquin","player-chesani-luciano","player-romero-lucas","player-perez-lezcano-nahuel","player-zapana-daniel","player-chino"],"teamB":["player-chemes-tomas","player-perez-lezcano-francisco","player-schneider-agustin","player-delpiano-carlos","player-boichuk-franco","player-panozzo-emiliano","player-conil-nahuel","player-pereyra-gabriel"],"scoreA":1,"scoreB":0,"scorers":["player-chemes-tomas","player-chemes-tomas","player-panozzo-emiliano","player-romero-lucas","player-perez-lezcano-francisco","player-cortez-joaquin","player-schneider-agustin","player-chino","player-chino","player-chino","player-chino","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"player-chino","comment":""},
  {"id":"match-2025-03-23","date":"2025-03-23","venue":"Brown","teamA":[],"teamB":["player-bustos-franco","player-panozzo-emiliano","player-martinez-alejandro","player-schneider-agustin","player-conil-nahuel","player-cardozo-manuel","player-chesani-luciano","player-pereyra-gabriel","player-perez-lezcano-nahuel","player-zapana-daniel","player-boichuk-franco","player-delpiano-carlos","player-chino","player-perez-lezcano-francisco"],"scoreA":0,"scoreB":0,"scorers":["player-bustos-franco","player-martinez-alejandro","player-martinez-alejandro","player-panozzo-emiliano","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-chino","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"player-pereyra-gabriel","comment":""},
  {"id":"match-2025-03-30","date":"2025-03-30","venue":"Brown","teamA":["player-memler-sebastian","player-pereyra-gabriel","player-romero-lucas","player-perez-lezcano-nahuel","player-chemes-tomas","player-boichuk-franco"],"teamB":["player-chesani-luciano","player-perez-lezcano-francisco","player-schneider-agustin","player-cortez-joaquin","player-panozzo-emiliano","player-zapana-daniel","player-chino","player-cardozo-manuel"],"scoreA":1,"scoreB":0,"scorers":["player-boichuk-franco","player-cardozo-manuel","player-panozzo-emiliano","player-panozzo-emiliano","player-romero-lucas","player-perez-lezcano-francisco","player-cortez-joaquin","player-chino","player-chino","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"player-pereyra-gabriel","comment":""},
  {"id":"match-2025-04-06","date":"2025-04-06","venue":"Brown","teamA":["player-bustos-franco","player-geslao-gaston","player-martinez-alejandro","player-cortez-joaquin","player-perez-lezcano-nahuel","player-chino"],"teamB":["player-romero-lucas","player-chemes-tomas","player-memler-sebastian","player-perez-lezcano-francisco","player-schneider-agustin","player-boichuk-franco","player-panozzo-emiliano","player-conil-nahuel"],"scoreA":1,"scoreB":0,"scorers":["player-memler-sebastian","player-memler-sebastian","player-delpiano-carlos","player-delpiano-carlos","player-romero-lucas","player-romero-lucas","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-cortez-joaquin","player-schneider-agustin","player-schneider-agustin","player-schneider-agustin","player-chino","player-chino"],"assisters":[],"mvp":"player-perez-lezcano-francisco","comment":""},
  {"id":"match-2025-04-13","date":"2025-04-13","venue":"Brown","teamA":["player-panozzo-emiliano","player-conil-nahuel","player-cortez-joaquin","player-chesani-luciano","player-boichuk-franco","player-delpiano-carlos","player-chino"],"teamB":["player-geslao-gaston","player-romero-lucas","player-chemes-tomas","player-memler-sebastian","player-zapana-daniel","player-pereyra-gabriel","player-cardozo-manuel"],"scoreA":1,"scoreB":0,"scorers":["player-delpiano-carlos","player-chesani-luciano","player-chesani-luciano","player-cardozo-manuel","player-cardozo-manuel","player-panozzo-emiliano","player-panozzo-emiliano","player-panozzo-emiliano","player-panozzo-emiliano","player-cortez-joaquin","player-cortez-joaquin","player-chino","player-chino","player-chino"],"assisters":[],"mvp":"player-panozzo-emiliano","comment":""},
  {"id":"match-2025-04-20","date":"2025-04-20","venue":"Brown","teamA":["player-cardozo-manuel","player-cortez-joaquin","player-pereyra-gabriel","player-romero-lucas","player-boichuk-franco","player-delpiano-carlos","player-chino"],"teamB":["player-kumagae-adriel","player-geslao-gaston","player-memler-sebastian","player-perez-lezcano-francisco","player-schneider-agustin","player-panozzo-emiliano","player-zapana-daniel"],"scoreA":1,"scoreB":0,"scorers":["player-romero-lucas","player-romero-lucas","player-perez-lezcano-francisco","player-cortez-joaquin","player-cortez-joaquin","player-cortez-joaquin","player-cortez-joaquin","player-schneider-agustin","player-schneider-agustin","player-chino"],"assisters":[],"mvp":"player-pereyra-gabriel","comment":""},
  {"id":"match-2025-04-27","date":"2025-04-27","venue":"Brown","teamA":["player-geslao-gaston","player-chesani-luciano","player-romero-lucas","player-zapana-daniel","player-chemes-tomas","player-boichuk-franco","player-chino"],"teamB":["player-memler-sebastian","player-perez-lezcano-francisco","player-delpiano-carlos","player-cortez-joaquin","player-conil-nahuel","player-pereyra-gabriel","player-cardozo-manuel"],"scoreA":1,"scoreB":0,"scorers":["player-boichuk-franco","player-boichuk-franco","player-boichuk-franco","player-romero-lucas","player-romero-lucas","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-chino","player-chino","player-chino","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"player-chemes-tomas","comment":""},
  {"id":"match-2025-05-04","date":"2025-05-04","venue":"Brown","teamA":["player-panozzo-emiliano","player-conil-nahuel","player-cortez-joaquin","player-perez-lezcano-nahuel","player-chemes-tomas","player-boichuk-franco","player-delpiano-carlos"],"teamB":["player-geslao-gaston","player-romero-lucas","player-memler-sebastian","player-perez-lezcano-francisco","player-zapana-daniel","player-pereyra-gabriel","player-chino","player-cardozo-manuel"],"scoreA":1,"scoreB":0,"scorers":["player-boichuk-franco","player-boichuk-franco","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-cortez-joaquin","player-cortez-joaquin","player-cortez-joaquin","player-chino","player-chino","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"","comment":""},
  {"id":"match-2025-05-11","date":"2025-05-11","venue":"Brown","teamA":["player-rodri","player-panozzo-emiliano","player-chesani-luciano","player-zapana-daniel","player-chemes-tomas","player-delpiano-carlos","player-chino"],"teamB":["player-martinez-alejandro","player-perez-lezcano-francisco","player-schneider-agustin","player-boichuk-franco","player-conil-nahuel","player-pereyra-gabriel","player-cardozo-manuel"],"scoreA":1,"scoreB":0,"scorers":["player-boichuk-franco","player-panozzo-emiliano","player-schneider-agustin","player-schneider-agustin","player-chino","player-chino","player-chino"],"assisters":[],"mvp":"player-chino","comment":""},
  {"id":"match-2025-05-25","date":"2025-05-25","venue":"Brown","teamA":["player-conil-nahuel","player-chesani-luciano","player-pereyra-gabriel","player-chemes-tomas"],"teamB":["player-delpiano-carlos","player-boichuk-franco","player-panozzo-emiliano","player-zapana-daniel","player-chino","player-cardozo-manuel"],"scoreA":1,"scoreB":0,"scorers":["player-chesani-luciano","player-boichuk-franco","player-chino","player-chino","player-chino","player-chino","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"player-chino","comment":""},
  {"id":"match-2025-06-01","date":"2025-06-01","venue":"Brown","teamA":[],"teamB":[],"scoreA":0,"scoreB":0,"scorers":["player-chemes-tomas","player-chemes-tomas","player-boichuk-franco","player-romero-lucas","player-romero-lucas","player-romero-lucas","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"","comment":""},
  {"id":"match-2025-06-15","date":"2025-06-15","venue":"Brown","teamA":["player-martinez-alejandro","player-schneider-agustin","player-zapana-daniel","player-chemes-tomas","player-chino"],"teamB":["player-chesani-luciano","player-memler-sebastian","player-delpiano-carlos","player-conil-nahuel","player-pereyra-gabriel","player-cardozo-manuel"],"scoreA":1,"scoreB":0,"scorers":["player-chemes-tomas","player-cardozo-manuel","player-schneider-agustin","player-chino","player-chino","player-pereyra-gabriel"],"assisters":[],"mvp":"","comment":""},
  {"id":"match-2025-06-29","date":"2025-06-29","venue":"Brown","teamA":["player-schneider-agustin","player-conil-nahuel","player-pereyra-gabriel","player-boichuk-franco","player-delpiano-carlos"],"teamB":["player-chesani-luciano","player-memler-sebastian","player-cortez-joaquin","player-panozzo-emiliano","player-zapana-daniel","player-chino","player-cardozo-manuel"],"scoreA":1,"scoreB":0,"scorers":["player-panozzo-emiliano","player-cortez-joaquin","player-cortez-joaquin","player-cortez-joaquin","player-schneider-agustin","player-schneider-agustin","player-schneider-agustin","player-schneider-agustin","player-schneider-agustin","player-chino","player-chino","player-chino","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"player-schneider-agustin","comment":""},
  {"id":"match-2025-07-06","date":"2025-07-06","venue":"Brown","teamA":[],"teamB":["player-rodri","player-geslao-gaston","player-panozzo-emiliano","player-memler-sebastian","player-schneider-agustin","player-conil-nahuel","player-cardozo-manuel","player-cortez-joaquin","player-pereyra-gabriel","player-romero-lucas","player-perez-lezcano-nahuel","player-zapana-daniel","player-chemes-tomas","player-chino","player-perez-lezcano-francisco"],"scoreA":0,"scoreB":0,"scorers":["player-chemes-tomas","player-cardozo-manuel","player-panozzo-emiliano","player-panozzo-emiliano","player-romero-lucas","player-romero-lucas","player-romero-lucas","player-perez-lezcano-francisco","player-schneider-agustin","player-chino","player-pereyra-gabriel"],"assisters":[],"mvp":"player-geslao-gaston","comment":""},
  {"id":"match-2025-07-13","date":"2025-07-13","venue":"Brown","teamA":["player-memler-sebastian","player-schneider-agustin","player-cardozo-manuel","player-romero-lucas","player-zapana-daniel","player-delpiano-carlos","player-chino"],"teamB":["player-bustos-franco","player-chesani-luciano","player-chemes-tomas","player-cortez-joaquin","player-boichuk-franco","player-conil-nahuel","player-pereyra-gabriel"],"scoreA":1,"scoreB":0,"scorers":["player-memler-sebastian","player-memler-sebastian","player-chesani-luciano","player-chesani-luciano","player-chemes-tomas","player-cardozo-manuel","player-cardozo-manuel","player-romero-lucas","player-romero-lucas","player-cortez-joaquin","player-cortez-joaquin","player-schneider-agustin"],"assisters":[],"mvp":"player-memler-sebastian","comment":""},
  {"id":"match-2025-07-20","date":"2025-07-20","venue":"Brown","teamA":["player-geslao-gaston","player-memler-sebastian","player-cardozo-manuel","player-pereyra-gabriel","player-romero-lucas","player-perez-lezcano-nahuel","player-delpiano-carlos"],"teamB":["player-bustos-franco","player-martinez-alejandro","player-chesani-luciano","player-perez-lezcano-francisco","player-cortez-joaquin","player-panozzo-emiliano","player-zapana-daniel","player-chino"],"scoreA":1,"scoreB":0,"scorers":["player-martinez-alejandro","player-chesani-luciano","player-chesani-luciano","player-cardozo-manuel","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-chino","player-chino","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"player-romero-lucas","comment":""}
];
const importedMatches2025Clausura = [
  {"id":"match-2025-08-03","date":"2025-08-03","venue":"Brown","teamA":["player-pereyra-gabriel","player-geslao-gaston","player-conil-nahuel","player-schneider-agustin","player-boichuk-franco","player-cortez-joaquin","player-memler-sebastian"],"teamB":["player-delpiano-carlos","player-romero-lucas","player-panozzo-emiliano","player-chino","player-cardozo-manuel","player-zapana-daniel","player-chesani-luciano"],"scoreA":1,"scoreB":0,"scorers":["player-delpiano-carlos","player-panozzo-emiliano","player-memler-sebastian","player-memler-sebastian","player-schneider-agustin","player-schneider-agustin","player-romero-lucas","player-romero-lucas","player-romero-lucas","player-romero-lucas","player-cortez-joaquin","player-cortez-joaquin","player-chesani-luciano","player-chesani-luciano","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"player-conil-nahuel","comment":""},
  {"id":"match-2025-08-10","date":"2025-08-10","venue":"Brown","teamA":[],"teamB":["player-kumagae-adriel","player-chino","player-zapana-daniel","player-pereyra-gabriel","player-delpiano-carlos","player-geslao-gaston","player-conil-nahuel","player-romero-lucas","player-boichuk-franco","player-cortez-joaquin","player-bustos-franco","player-chesani-luciano","player-memler-sebastian"],"scoreA":0,"scoreB":0,"scorers":["player-boichuk-franco","player-memler-sebastian","player-bustos-franco","player-chino","player-chino","player-chino","player-cortez-joaquin","player-chesani-luciano","player-chesani-luciano"],"assisters":[],"mvp":"player-kumagae-adriel","comment":""},
  {"id":"match-2025-08-17","date":"2025-08-17","venue":"Brown","teamA":["player-geslao-gaston","player-yavorski-javier","player-conil-nahuel","player-romero-lucas","player-boichuk-franco","player-bustos-franco","player-chesani-luciano"],"teamB":["player-delpiano-carlos","player-perez-lezcano-francisco","player-panozzo-emiliano","player-chino","player-pereyra-gabriel","player-cardozo-manuel","player-memler-sebastian","player-zapana-daniel"],"scoreA":1,"scoreB":0,"scorers":["player-cardozo-manuel","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-chino","player-pereyra-gabriel","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier"],"assisters":[],"mvp":"player-yavorski-javier","comment":""},
  {"id":"match-2025-08-24","date":"2025-08-24","venue":"Brown","teamA":["player-delpiano-carlos","player-martinez-alejandro","player-schneider-agustin","player-boichuk-franco","player-cortez-joaquin","player-memler-sebastian"],"teamB":["player-sena-ian","player-yavorski-javier","player-cardozo-manuel","player-bustos-franco","player-zapana-daniel","player-chesani-luciano"],"scoreA":1,"scoreB":0,"scorers":["player-schneider-agustin","player-schneider-agustin","player-schneider-agustin","player-yavorski-javier"],"assisters":[],"mvp":"player-boichuk-franco","comment":""},
  {"id":"match-2025-09-14","date":"2025-09-14","venue":"Brown","teamA":["player-delpiano-carlos","player-romero-lucas","player-schneider-agustin","player-cortez-joaquin","player-bustos-franco"],"teamB":["player-martinez-alejandro","player-panozzo-emiliano","player-chino","player-pereyra-gabriel","player-chesani-luciano"],"scoreA":1,"scoreB":0,"scorers":["player-panozzo-emiliano","player-schneider-agustin","player-chesani-luciano"],"assisters":[],"mvp":"player-chesani-luciano","comment":""},
  {"id":"match-2025-09-28","date":"2025-09-28","venue":"Brown","teamA":[],"teamB":["player-rodri","player-sena-ian","player-cardozo-manuel","player-perez-lezcano-francisco","player-zapana-daniel","player-yavorski-javier","player-conil-nahuel","player-schneider-agustin","player-boichuk-franco","player-bustos-franco","player-memler-sebastian","player-chesani-luciano"],"scoreA":0,"scoreB":0,"scorers":["player-sena-ian","player-cardozo-manuel","player-schneider-agustin","player-schneider-agustin","player-bustos-franco","player-bustos-franco","player-bustos-franco","player-bustos-franco","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier"],"assisters":[],"mvp":"player-bustos-franco","comment":""},
  {"id":"match-2025-10-05","date":"2025-10-05","venue":"Brown","teamA":["player-chino","player-panozzo-emiliano","player-martinez-alejandro","player-boichuk-franco","player-cortez-joaquin","player-chesani-luciano","player-memler-sebastian"],"teamB":["player-perez-lezcano-francisco","player-schneider-agustin","player-cardozo-manuel","player-zapana-daniel"],"scoreA":1,"scoreB":0,"scorers":["player-panozzo-emiliano","player-perez-lezcano-francisco","player-chino","player-chino","player-cortez-joaquin","player-cortez-joaquin","player-cortez-joaquin","player-cortez-joaquin"],"assisters":[],"mvp":"player-cortez-joaquin","comment":""},
  {"id":"match-2025-10-12","date":"2025-10-12","venue":"Brown","teamA":["player-cardozo-manuel","player-perez-lezcano-francisco","player-conil-nahuel","player-romero-lucas","player-bustos-franco","player-chesani-luciano","player-memler-sebastian"],"teamB":["player-schneider-agustin","player-chino","player-pereyra-gabriel","player-cortez-joaquin","player-zapana-daniel"],"scoreA":1,"scoreB":0,"scorers":["player-memler-sebastian","player-memler-sebastian","player-bustos-franco","player-romero-lucas","player-romero-lucas","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-chino","player-cortez-joaquin","player-cortez-joaquin","player-chesani-luciano","player-chesani-luciano","player-pereyra-gabriel"],"assisters":[],"mvp":"player-chesani-luciano","comment":""},
  {"id":"match-2025-10-19","date":"2025-10-19","venue":"Brown","teamA":["player-zapana-daniel","player-panozzo-emiliano","player-yavorski-javier","player-schneider-agustin","player-bustos-franco","player-chesani-luciano","player-memler-sebastian"],"teamB":["player-geslao-gaston","player-romero-lucas","player-perez-lezcano-francisco","player-pereyra-gabriel","player-cortez-joaquin"],"scoreA":1,"scoreB":0,"scorers":["player-memler-sebastian","player-memler-sebastian","player-bustos-franco","player-romero-lucas","player-romero-lucas","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-chino","player-cortez-joaquin","player-cortez-joaquin","player-chesani-luciano","player-chesani-luciano","player-pereyra-gabriel"],"assisters":[],"mvp":"player-perez-lezcano-francisco","comment":""},
  {"id":"match-2025-11-02","date":"2025-11-02","venue":"Brown","teamA":[],"teamB":["player-cardozo-manuel","player-perez-lezcano-francisco","player-chino","player-zapana-daniel","player-pereyra-gabriel","player-panozzo-emiliano","player-martinez-alejandro","player-yavorski-javier","player-conil-nahuel","player-boichuk-franco","player-cortez-joaquin","player-chesani-luciano","player-memler-sebastian"],"scoreA":0,"scoreB":0,"scorers":["player-martinez-alejandro","player-boichuk-franco","player-cardozo-manuel","player-panozzo-emiliano","player-panozzo-emiliano","player-panozzo-emiliano","player-panozzo-emiliano","player-memler-sebastian","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-chino","player-chino","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier"],"assisters":[],"mvp":"player-panozzo-emiliano","comment":""},
  {"id":"match-2025-11-23","date":"2025-11-23","venue":"Brown","teamA":["player-sena-ian","player-zapana-daniel","player-pereyra-gabriel","player-yavorski-javier","player-bustos-franco","player-chesani-luciano"],"teamB":["player-perez-lezcano-francisco","player-panozzo-emiliano","player-cardozo-manuel","player-boichuk-franco","player-cortez-joaquin","player-memler-sebastian"],"scoreA":1,"scoreB":0,"scorers":["player-sena-ian","player-sena-ian","player-boichuk-franco","player-bustos-franco","player-cortez-joaquin","player-chesani-luciano","player-chesani-luciano","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel","player-pereyra-gabriel"],"assisters":[],"mvp":"player-chesani-luciano","comment":""},
  {"id":"match-2025-11-30","date":"2025-11-30","venue":"Brown","teamA":[],"teamB":["player-cabrera-gonzalo","player-chemes-tomas","player-cardozo-manuel","player-chino","player-zapana-daniel","player-pereyra-gabriel","player-panozzo-emiliano","player-yavorski-javier","player-romero-lucas","player-boichuk-franco","player-cortez-joaquin","player-bustos-franco","player-chesani-luciano"],"scoreA":0,"scoreB":0,"scorers":["player-cabrera-gonzalo","player-cabrera-gonzalo","player-boichuk-franco","player-boichuk-franco","player-cardozo-manuel","player-cardozo-manuel","player-cardozo-manuel","player-bustos-franco","player-romero-lucas","player-romero-lucas","player-romero-lucas","player-chino","player-chino","player-chesani-luciano","player-chesani-luciano","player-chesani-luciano","player-pereyra-gabriel","player-pereyra-gabriel","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier"],"assisters":[],"mvp":"player-chesani-luciano","comment":""}
];
const importedMatches = [
  ...importedMatches2025,
  ...importedMatches2025Clausura,
  {"id":"match-2026-03-01","date":"2026-03-01","venue":"Brown","teamA":["player-cardozo-manuel","player-chesani-luciano","player-geslao-gaston","player-jp","player-memler-sebastian","player-pereyra-gabriel","player-romero-lucas"],"teamB":["player-bustos-franco","player-conil-nahuel","player-cortez-joaquin","player-delpiano-carlos","player-duarte-lucas","player-panozzo-emiliano"],"scoreA":7,"scoreB":5,"scorers":["player-bustos-franco","player-cardozo-manuel","player-chesani-luciano","player-chesani-luciano","player-cortez-joaquin","player-cortez-joaquin","player-duarte-lucas","player-duarte-lucas","player-jp","player-jp","player-jp","player-memler-sebastian"],"assisters":[],"mvp":"player-jp","comment":""},
  {"id":"match-2026-03-08","date":"2026-03-08","venue":"Brown","teamA":["player-conil-nahuel","player-cortez-joaquin","player-delpiano-carlos","player-jp","player-panozzo-emiliano"],"teamB":["player-cardozo-manuel","player-martinez-alejandro","player-memler-sebastian","player-pereyra-gabriel","player-perez-lezcano-francisco"],"scoreA":6,"scoreB":1,"scorers":["player-cortez-joaquin","player-cortez-joaquin","player-delpiano-carlos","player-jp","player-jp","player-jp","player-perez-lezcano-francisco"],"assisters":[],"mvp":"player-panozzo-emiliano","comment":""},
  {"id":"match-2026-03-15","date":"2026-03-15","venue":"Brown","teamA":["player-bustos-franco","player-cardozo-manuel","player-chemes-tomas","player-chesani-luciano","player-geslao-gaston","player-memler-sebastian","player-romero-lucas"],"teamB":["player-chino","player-cortez-joaquin","player-delpiano-carlos","player-jp","player-panozzo-emiliano"],"scoreA":7,"scoreB":4,"scorers":["player-bustos-franco","player-chemes-tomas","player-chesani-luciano","player-chino","player-jp","player-jp","player-memler-sebastian","player-memler-sebastian","player-memler-sebastian","player-panozzo-emiliano","player-romero-lucas"],"assisters":[],"mvp":"player-chemes-tomas","comment":""},
  {"id":"match-2026-03-22","date":"2026-03-22","venue":"Brown","teamA":["player-chesani-luciano","player-cortez-joaquin","player-geslao-gaston","player-memler-sebastian","player-rodri","player-romero-lucas","player-yavorski-javier"],"teamB":["player-cardozo-manuel","player-chino","player-conil-nahuel","player-jp","player-martinez-alejandro","player-panozzo-emiliano","player-schneider-agustin"],"scoreA":8,"scoreB":7,"scorers":["player-chino","player-chino","player-chino","player-chino","player-cortez-joaquin","player-jp","player-martinez-alejandro","player-memler-sebastian","player-memler-sebastian","player-panozzo-emiliano","player-romero-lucas","player-romero-lucas","player-romero-lucas","player-yavorski-javier","player-yavorski-javier"],"assisters":[],"mvp":"player-yavorski-javier","comment":""},
  {"id":"match-2026-03-29","date":"2026-03-29","venue":"Brown","teamA":["player-bustos-franco","player-chesani-luciano","player-conil-nahuel","player-memler-sebastian","player-pereyra-gabriel","player-rodri","player-schneider-agustin"],"teamB":["player-cardozo-manuel","player-chino","player-cortez-joaquin","player-delpiano-carlos","player-geslao-gaston","player-martinez-alejandro","player-yavorski-javier"],"scoreA":9,"scoreB":6,"scorers":["player-chesani-luciano","player-chino","player-chino","player-chino","player-cortez-joaquin","player-memler-sebastian","player-memler-sebastian","player-memler-sebastian","player-pereyra-gabriel","player-pereyra-gabriel","player-schneider-agustin","player-schneider-agustin","player-schneider-agustin","player-yavorski-javier","player-yavorski-javier"],"assisters":[],"mvp":"player-conil-nahuel","comment":""},
  {"id":"match-2026-04-05","date":"2026-04-05","venue":"Brown","teamA":["player-cardozo-manuel","player-panozzo-emiliano","player-pereyra-gabriel","player-schneider-agustin"],"teamB":["player-chino","player-cortez-joaquin","player-rodri"],"scoreA":6,"scoreB":2,"scorers":["player-cardozo-manuel","player-chino","player-cortez-joaquin","player-pereyra-gabriel","player-pereyra-gabriel","player-schneider-agustin","player-schneider-agustin","player-schneider-agustin"],"assisters":[],"mvp":"","comment":""},
  {"id":"match-2026-04-19","date":"2026-04-19","venue":"Brown","teamA":["player-bustos-franco","player-cardozo-manuel","player-chesani-luciano","player-chino","player-conil-nahuel","player-cortez-joaquin","player-memler-sebastian"],"teamB":["player-fernandez-harry-guillermo","player-martinez-alejandro","player-panozzo-emiliano","player-pereyra-gabriel","player-rodri","player-romero-lucas","player-yavorski-javier"],"scoreA":8,"scoreB":7,"scorers":["player-bustos-franco","player-bustos-franco","player-cardozo-manuel","player-chesani-luciano","player-chino","player-chino","player-chino","player-memler-sebastian","player-panozzo-emiliano","player-panozzo-emiliano","player-pereyra-gabriel","player-pereyra-gabriel","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier"],"assisters":[],"mvp":"player-chino","comment":""},
  {"id":"match-2026-04-26","date":"2026-04-26","venue":"Brown","teamA":["player-bustos-franco","player-cardozo-manuel","player-cortez-joaquin","player-fernandez-harry-guillermo","player-geslao-gaston","player-pereyra-gabriel","player-perez-lezcano-francisco","player-romero-lucas","player-yavorski-javier"],"teamB":["player-boichuk-franco","player-cabrera-gabriel","player-chesani-luciano","player-chino","player-conil-nahuel","player-martinez-alejandro","player-memler-sebastian","player-panozzo-emiliano","player-schneider-agustin"],"scoreA":5,"scoreB":4,"scorers":["player-bustos-franco","player-cabrera-gabriel","player-panozzo-emiliano","player-perez-lezcano-francisco","player-schneider-agustin","player-schneider-agustin","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier"],"assisters":[],"mvp":"player-yavorski-javier","comment":""},
  {"id":"match-2026-05-03","date":"2026-05-03","venue":"Brown","teamA":[],"teamB":["player-boichuk-franco","player-bustos-franco","player-cardozo-manuel","player-chino","player-conil-nahuel","player-fernandez-harry-guillermo","player-geslao-gaston","player-jp","player-memler-sebastian","player-panozzo-emiliano","player-pereyra-gabriel","player-perez-lezcano-francisco","player-schneider-agustin","player-yavorski-javier"],"scoreA":6,"scoreB":6,"scorers":["player-chino","player-jp","player-memler-sebastian","player-pereyra-gabriel","player-perez-lezcano-francisco","player-perez-lezcano-francisco","player-schneider-agustin","player-schneider-agustin","player-schneider-agustin","player-schneider-agustin","player-yavorski-javier","player-yavorski-javier"],"assisters":[],"mvp":"player-schneider-agustin","comment":""},
  {"id":"match-2026-05-17","date":"2026-05-17","venue":"Brown","teamA":["player-cabrera-gabriel","player-cardozo-manuel","player-chesani-luciano","player-memler-sebastian","player-romero-lucas","player-schneider-agustin"],"teamB":["player-boichuk-franco","player-chino","player-geslao-gaston","player-martinez-alejandro","player-pereyra-gabriel"],"scoreA":8,"scoreB":2,"scorers":["player-cabrera-gabriel","player-cardozo-manuel","player-cardozo-manuel","player-chino","player-memler-sebastian","player-pereyra-gabriel","player-romero-lucas","player-romero-lucas","player-schneider-agustin","player-schneider-agustin"],"assisters":[],"mvp":"player-memler-sebastian","comment":""},
  {"id":"match-2026-05-24","date":"2026-05-24","venue":"Brown","teamA":["player-bustos-franco","player-chesani-luciano","player-delpiano-carlos","player-martinez-alejandro","player-memler-sebastian","player-pereyra-gabriel"],"teamB":["player-cardozo-manuel","player-fernandez-harry-guillermo","player-yavorski-javier"],"scoreA":10,"scoreB":3,"scorers":["player-bustos-franco","player-bustos-franco","player-bustos-franco","player-bustos-franco","player-chesani-luciano","player-chesani-luciano","player-chesani-luciano","player-delpiano-carlos","player-martinez-alejandro","player-martinez-alejandro","player-yavorski-javier","player-yavorski-javier","player-yavorski-javier"],"assisters":[],"mvp":"player-chesani-luciano","comment":""}
];

const positionRatings = {
  goalkeeper: {
    label: "Arquero",
    legacy: "Arquero",
    statLabels: { pace: "Estirada", shooting: "Reflejos", passing: "Saque", dribbling: "Seguridad de manos", defense: "Posicionamiento", physical: "Achique" },
    weights: { pace: 0.15, shooting: 0.25, passing: 0.05, dribbling: 0.15, defense: 0.20, physical: 0.20 }
  },
  field: {
    label: "Jugador de campo",
    legacy: "Jugador de campo",
    statLabels: { pace: "Ritmo", shooting: "Tiro", passing: "Pase", dribbling: "Regate", defense: "Defensa", physical: "Físico" },
    weights: { pace: 1, shooting: 1, passing: 1, dribbling: 1, defense: 1, physical: 1 }
  },
  defense: {
    label: "Defensa",
    legacy: "Defensor",
    statLabels: { pace: "Ritmo", shooting: "Tiro", passing: "Pase", dribbling: "Regate", defense: "Defensa", physical: "Fisico" },
    weights: { pace: 0.10, shooting: 0.03, passing: 0.10, dribbling: 0.07, defense: 0.45, physical: 0.25 }
  },
  fullback: {
    label: "Defensa / lateral",
    legacy: "Defensor",
    statLabels: { pace: "Ritmo", shooting: "Tiro", passing: "Pase", dribbling: "Regate", defense: "Defensa", physical: "Fisico" },
    weights: { pace: 0.25, shooting: 0.03, passing: 0.15, dribbling: 0.12, defense: 0.30, physical: 0.15 }
  },
  midfielder: {
    label: "Mediocampista",
    legacy: "Mediocampista",
    statLabels: { pace: "Ritmo", shooting: "Tiro", passing: "Pase", dribbling: "Regate", defense: "Defensa", physical: "Fisico" },
    weights: { pace: 0.12, shooting: 0.12, passing: 0.32, dribbling: 0.22, defense: 0.10, physical: 0.12 }
  },
  forward: {
    label: "Delantero",
    legacy: "Delantero",
    statLabels: { pace: "Ritmo", shooting: "Tiro", passing: "Pase", dribbling: "Regate", defense: "Defensa", physical: "Fisico" },
    weights: { pace: 0.18, shooting: 0.38, passing: 0.10, dribbling: 0.17, defense: 0.02, physical: 0.15 }
  },
  winger: {
    label: "Delantero / extremo",
    legacy: "Delantero",
    statLabels: { pace: "Ritmo", shooting: "Tiro", passing: "Pase", dribbling: "Regate", defense: "Defensa", physical: "Fisico" },
    weights: { pace: 0.30, shooting: 0.22, passing: 0.12, dribbling: 0.28, defense: 0.02, physical: 0.06 }
  }
};

let state = loadState();
let pendingDraw = null;
let calendarYear = Number(currentSeason);
let selectedCalendarDate = null;
let selectedRankingYear = currentSeason;
let selectedPairsSeason = currentSeason;
let selectedPlayerPairSeason = currentSeason;
let selectedRivalrySeason = currentSeason;
let selectedAwardsSeason = currentSeason;
let playerGalleryTimer = null;
let playerGalleryIndex = 0;
let pendingGalleryPlayerId = "";
const surveyStats = [
  ["overall", "Media"],
  ["pace", "Ritmo"],
  ["shooting", "Tiro"],
  ["passing", "Pase"],
  ["dribbling", "Regate"],
  ["defense", "Defensa"],
  ["physical", "Fisico"]
];

const $ = (id) => document.getElementById(id);

// ===== Fotos optimizadas =====
// Las fotos de assets/ tienen una copia liviana en .webp dentro de una carpeta "opt".
// Si la copia no existe (foto nueva), el navegador vuelve sola a la original.
function optimizedSrc(src) {
  if (typeof src !== "string") return "";
  const m = src.match(/^(assets\/(?:players|gallery|mvp))\/([^/]+)\.(png|jpe?g)$/i);
  return m ? `${m[1]}/opt/${m[2]}.webp` : src;
}
function imgAttrs(src) {
  const opt = optimizedSrc(src);
  return opt !== src ? `src="${opt}" data-fallback="${src}"` : `src="${src}"`;
}
document.addEventListener("error", (event) => {
  const img = event.target;
  if (img.tagName !== "IMG" || !img.dataset.fallback) return;
  const original = img.dataset.fallback;
  delete img.dataset.fallback;
  img.src = original;
}, true);

// ===== Fechas legibles =====
const monthShort = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const monthLong = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function formatDate(iso, long = false) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return long ? `${d} de ${monthLong[m - 1]} de ${y}` : `${d} ${monthShort[m - 1]} ${y}`;
}

// ===== Goles por equipo, contados desde los goleadores cargados =====
function teamGoals(match) {
  const a = match.scorers.filter((id) => match.teamA.includes(id)).length;
  const b = match.scorers.filter((id) => match.teamB.includes(id)).length;
  const outcome = match.scoreA > match.scoreB ? "A" : match.scoreB > match.scoreA ? "B" : "draw";
  const derived = a > b ? "A" : b > a ? "B" : "draw";
  const ok = match.teamA.length > 0 && match.teamB.length > 0 && (a + b) > 0 && derived === outcome;
  return { a, b, ok };
}

function winnerSide(match) {
  return match.scoreA > match.scoreB ? "A" : match.scoreB > match.scoreA ? "B" : "draw";
}

function firstSundayOf(year) {
  const d = new Date(Number(year), 0, 1);
  while (d.getDay() !== 0) d.setDate(d.getDate() + 1);
  return localIsoDate(d);
}

function seasonEmpty(season, panel) {
  const prev = String(Number(currentSeason) - 1);
  if (season !== currentSeason) return empty("No hay datos para esta temporada.");
  return `<div class="season-empty">
    <p><strong>La temporada ${currentSeason} todavía no empezó.</strong> El primer domingo es el ${formatDate(firstSundayOf(currentSeason), true)}.</p>
    ${state.matches.some((m) => m.date.startsWith(prev)) ? `<button class="link-btn" type="button" data-season-jump="${panel}:${prev}">Ver ${prev}</button>` : ""}
  </div>`;
}

function playerAvatar(p, size = "") {
  if (!p) return `<span class="avatar-sm ${size}"></span>`;
  return `<span class="avatar-sm ${size}">${p.photo ? `<img ${imgAttrs(p.photo)} alt="" loading="lazy" style="object-position:${p.photoFocus || "center 22%"}">` : initials(p.nickname)}</span>`;
}

function formPills(results) {
  const names = { V: "Victoria", E: "Empate", D: "Derrota" };
  return results.map((r) => `<span class="form-pill ${r}" title="${names[r] || r}">${r}</span>`).join("");
}
const avg = (nums) => Math.round(nums.reduce((a, b) => a + Number(b), 0) / nums.length);
const pct = (wins, played) => played ? Math.round((wins / played) * 100) : 0;
// Invitados: juegan el partido pero no son del plantel. No se guardan como jugadores
// ni cuentan en tablas, rankings, duplas o rivalidades.
const guestPlayers = [1, 2, 3, 4].map((n) => ({
  id: `invitado-${n}`, nickname: n === 1 ? "Invitado" : `Invitado ${n}`, guest: true, aliases: [], tags: [], cardStyle: "normal", role: "field",
  position: "Jugador de campo", overall: 70, pace: 70, shooting: 70, passing: 70, dribbling: 70, defense: 70, physical: 70
}));
const isGuest = (id) => typeof id === "string" && id.startsWith("invitado-");
const byId = (id) => (isGuest(id) ? guestPlayers.find((p) => p.id === id) : state.players.find((p) => p.id === id));
const today = () => localIsoDate(new Date());

function loadState() {
  const saved = localStorage.getItem(storageKey);
  const loaded = saved ? JSON.parse(saved) : { players: [], matches: [] };
  if (!loaded.players.length) loaded.players = defaultRoster();
  return withImportedData(loaded);
}

function saveState() {
  if (MB_TEST) return;
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function setupSupabase() {
  if (!window.supabase) {
    updateCloudStatus("Sin conexión Supabase");
    return;
  }
  supabaseClient = window.supabase.createClient(supabaseConfig.url, supabaseConfig.key);
  if (MB_TEST) blockWritesInTest(supabaseClient);
  supabaseClient.auth.getSession().then(({ data }) => {
    currentUser = data.session?.user || null;
    updateCloudStatus();
  });
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;
    updateCloudStatus();
  });
}

function updateCloudStatus(message) {
  if (message) {
    $("auth-status").textContent = message;
    updateAdminVisibility();
    return;
  }
  $("auth-status").textContent = currentUser ? `Admin: ${currentUser.email}` : "";
  $("login-open").classList.toggle("hidden", Boolean(currentUser));
  $("logout-button").classList.toggle("hidden", !currentUser);
  $("cloud-save").disabled = !currentUser;
  updateAdminVisibility();
  document.dispatchEvent(new Event("mb:auth"));
}

function isAdmin() {
  return Boolean(currentUser);
}

function updateAdminVisibility() {
  document.querySelectorAll("[data-admin-only]").forEach((element) => {
    element.toggleAttribute("hidden", !isAdmin());
  });
  if (!isAdmin()) {
    $("player-form")?.classList.add("hidden");
    $("match-form")?.classList.add("hidden");
    $("draw-actions")?.classList.add("hidden");
  }
}

function requireAdmin() {
  if (isAdmin()) return true;
  alert("Tenes que ingresar como admin para editar datos.");
  return false;
}

async function loadFromCloud({ quiet = false } = {}) {
  if (!supabaseClient) return;
  const { data, error } = await supabaseClient
    .from("app_state")
    .select("data")
    .eq("id", "main")
    .maybeSingle();
  if (error) {
    if (!quiet) alert("No pude cargar datos desde Supabase. Revisá que hayas creado la tabla app_state.");
    return;
  }
  if (!data?.data?.players || !data?.data?.matches) return;
  try {
    state = withImportedData(data.data);
    renderAll();
  } catch (e) {
    console.error("Error procesando datos de la nube:", e);
    if (!quiet) alert("Error al procesar datos de la nube. Usando datos locales.");
    return;
  }
  if (!quiet) alert("Datos cargados desde la nube.");
}

async function saveToCloud({ quiet = false } = {}) {
  if (!supabaseClient || !currentUser) {
    if (!quiet) alert("Primero tenés que ingresar como admin.");
    return;
  }
  const { error } = await supabaseClient
    .from("app_state")
    .upsert({ id: "main", data: state, updated_at: new Date().toISOString() });
  if (error) {
    if (!quiet) alert("No pude guardar en Supabase. Revisá permisos/RLS de app_state.");
    else updateCloudStatus("No pude autoguardar en la nube");
    return;
  }
  if (!quiet) alert("Datos guardados en la nube.");
  else updateCloudStatus("Cambios guardados en la nube");
  return true;
}

async function loginAdmin(email, password) {
  if (!supabaseClient) {
    $("login-message").textContent = "Supabase no está disponible.";
    return;
  }
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) {
    $("login-message").textContent = "No pude ingresar. Revisá email y contraseña.";
    return;
  }
  $("login-message").textContent = "";
  closeLoginModal();
}

async function logoutAdmin() {
  if (!supabaseClient) return;
  await supabaseClient.auth.signOut();
}

function exportData() {
  const payload = {
    app: "Movimiento Balon",
    version: dataVersion,
    exportedAt: new Date().toISOString(),
    state
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `movimiento-balon-backup-${today()}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const importedState = parsed.state || parsed;
      if (!Array.isArray(importedState.players) || !Array.isArray(importedState.matches)) {
        throw new Error("Formato invalido");
      }
      state = withImportedData(importedState);
      renderAll();
      alert("Datos importados correctamente.");
    } catch (error) {
      alert("No pude importar ese archivo. Revisá que sea un backup JSON de Movimiento Balon.");
    }
  };
  reader.readAsText(file);
}

function uid(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function rosterId(name) {
  return `player-${name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
}

function displayPlayerName(name) {
  return name.replace(/,\s*/g, " ").replace(/\s+/g, " ").trim();
}

function normalizePlayerId(id) {
  return playerIdAliases[id] || id;
}

function cleanPlayerIds(ids) {
  return ids.map(normalizePlayerId).filter((id) => !removedPlayerIds.has(id));
}

function normalizeGalleryList(value) {
  if (Array.isArray(value)) return value.map((src) => String(src).trim()).filter(Boolean);
  if (typeof value === "string") return value.split(/\n|;/).map((src) => src.trim()).filter(Boolean);
  return [];
}

function normalizePlayerPosition(value, fallback = "midfielder") {
  if (positionRatings[value]) return value;
  if (!value) return positionRatings[fallback] ? fallback : "";
  const normalized = String(value || "").toLowerCase();
  if (normalized.includes("arquero")) return "goalkeeper";
  if (normalized.includes("lateral")) return "fullback";
  if (normalized.includes("def")) return "defense";
  if (normalized.includes("medio") || normalized.includes("volante")) return "midfielder";
  if (normalized.includes("extremo")) return "winger";
  if (normalized.includes("del")) return "forward";
  if (positionRatings[fallback]) return fallback;
  return "midfielder";
}

function playerPositions(player) {
  return [goalkeeperIds.includes(player.id) || player.role === "goalkeeper" ? "goalkeeper" : "field"];
}

function positionLabel(value) {
  return positionRatings[value]?.label || "Jugador de campo";
}

function primaryLegacyPosition(player) {
  return playerPositions(player)[0] === "goalkeeper" ? "Arquero" : "Jugador de campo";
}

function suggestedRatingForPosition(player, position) {
  const weights = positionRatings[position]?.weights;
  if (!weights) return rating(player);
  const totalWeight = Object.values(weights).reduce((sum, weight) => sum + weight, 0) || 1;
  return Math.round((
    Number(player.pace || 0) * weights.pace +
    Number(player.shooting || 0) * weights.shooting +
    Number(player.passing || 0) * weights.passing +
    Number(player.dribbling || 0) * weights.dribbling +
    Number(player.defense || 0) * weights.defense +
    Number(player.physical || 0) * weights.physical
  ) / totalWeight);
}

function suggestedPlayerRating(player) {
  const positions = playerPositions(player);
  if (!positions.length) return rating(player);
  return Math.max(...positions.map((position) => suggestedRatingForPosition(player, position)));
}

function playerPositionSummary(player) {
  return playerPositions(player).map(positionLabel).join(" | ");
}

function defaultRoster() {
  return rosterNames.map((name) => {
    const id = rosterId(name);
    return {
    id,
    nickname: playerNameOverrides[id] || displayPlayerName(name),
    position: goalkeeperIds.includes(id) ? "Arquero" : "Jugador de campo",
    role: goalkeeperIds.includes(id) ? "goalkeeper" : "field",
    positionPrimary: goalkeeperIds.includes(id) ? "goalkeeper" : "field",
    positionSecondary: "",
    foot: "Derecha",
    photo: playerPhotoMap[id] || "",
    gallery: [],
    cardStyle: "normal",
    pace: 70,
    shooting: 70,
    passing: 70,
    dribbling: 70,
    defense: 70,
    physical: 70,
    ...(playerAttributeOverrides[id] || {})
  };
  });
}

function restoreRoster() {
  const existing = new Set(state.players.map((p) => p.nickname.toLowerCase()));
  const missing = defaultRoster().filter((p) => !existing.has(p.nickname.toLowerCase()));
  state.players.push(...missing);
  renderAll();
}

function withImportedData(loaded) {
  const normalizedPlayers = new Map();
  loaded.players.forEach((player) => {
    player.id = normalizePlayerId(player.id);
    if (!removedPlayerIds.has(player.id) && !normalizedPlayers.has(player.id)) normalizedPlayers.set(player.id, player);
  });
  loaded.players = [...normalizedPlayers.values()];
  const existingPlayers = new Set(loaded.players.map((p) => p.id));
  const basePlayers = Object.fromEntries(defaultRoster().map((player) => [player.id, player]));
  defaultRoster().forEach((player) => {
    if (!existingPlayers.has(player.id)) loaded.players.push(player);
  });
  loaded.players.forEach((player) => {
    const basePlayer = basePlayers[player.id];
    player.nickname = displayPlayerName(player.nickname);
    if (playerNameOverrides[player.id]) player.nickname = playerNameOverrides[player.id];
    if (playerPhotoMap[player.id] || (!player.photo && basePlayer?.photo)) player.photo = playerPhotoMap[player.id] || basePlayer.photo;
    if (playerPhotoFocusMap[player.id]) player.photoFocus = playerPhotoFocusMap[player.id];
    if (!["normal", "legend"].includes(player.cardStyle)) player.cardStyle = "normal";
    if (!player.aliases) player.aliases = defaultPlayerAliases[player.id] || [];
    player.gallery = normalizeGalleryList(player.gallery);
    const role = playerPositions(player)[0];
    player.role = role;
    player.position = role === "goalkeeper" ? "Arquero" : "Jugador de campo";
    player.positionPrimary = role;
    player.positionSecondary = "";
    if (player.id === "player-fernandez-harry-guillermo" && !Array.isArray(player.tags)) player.tags = ["Defensor"];
    ["overall", "pace", "shooting", "passing", "dribbling", "defense", "physical"].forEach((key) => {
      if ((player[key] === undefined || player[key] === "") && basePlayer?.[key] !== undefined) player[key] = basePlayer[key];
    });
  });
  if (!loaded.galleryUploads) loaded.galleryUploads = [];
  const existingMatches = new Set(loaded.matches.map((match) => match.id));
  importedMatches.forEach((match) => {
    if (!existingMatches.has(match.id)) loaded.matches.push({ ...match, comment: "", assisters: [] });
  });
  loaded.matches.forEach((match) => {
    if (match.comment && match.comment.startsWith("Migrado desde")) match.comment = "";
    match.teamA = cleanPlayerIds(match.teamA || []);
    match.teamB = cleanPlayerIds(match.teamB || []);
    match.scorers = cleanPlayerIds(match.scorers || []);
    match.mvp = removedPlayerIds.has(normalizePlayerId(match.mvp)) ? "" : normalizePlayerId(match.mvp || "");
    match.goalOfMatch = removedPlayerIds.has(normalizePlayerId(match.goalOfMatch)) ? "" : normalizePlayerId(match.goalOfMatch || "");
    match.assisters = [];
  });
  return loaded;
}

function initials(name) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

function rating(player) {
  if (player.overall) return player.overall;
  return avg([player.pace, player.shooting, player.passing, player.dribbling, player.defense, player.physical]);
}

// Media con la carta especial que tenga puesta (cartas.js). rating() sigue siendo la base.
function mediaCarta(player) {
  return Math.min(99, rating(player) + (typeof cartaSuma === "function" ? cartaSuma(player.id) : 0));
}

function playerStats(matches = state.matches) {
  const stats = Object.fromEntries(state.players.map((p) => [p.id, {
    played: 0, wins: 0, draws: 0, losses: 0, goals: 0, mvp: 0, golDelPartido: 0, points: 0,
    streak: "Sin partidos", last: []
  }]));

  [...matches].sort((a, b) => a.date.localeCompare(b.date)).forEach((match) => {
    const aWon = match.scoreA > match.scoreB;
    const bWon = match.scoreB > match.scoreA;
    const draw = match.scoreA === match.scoreB;
    const apply = (id, team) => {
      if (!stats[id]) return;
      const won = draw ? false : (team === "A" ? aWon : bWon);
      const lost = draw ? false : !won;
      stats[id].played += 1;
      stats[id].wins += won ? 1 : 0;
      stats[id].draws += draw ? 1 : 0;
      stats[id].losses += lost ? 1 : 0;
      stats[id].points += won ? 3 : draw ? 1 : 0;
      stats[id].last.push(won ? "V" : draw ? "E" : "D");
    };
    match.teamA.forEach((id) => apply(id, "A"));
    match.teamB.forEach((id) => apply(id, "B"));
    match.scorers.forEach((id) => stats[id] && (stats[id].goals += 1));
    if (stats[match.mvp]) stats[match.mvp].mvp += 1;
    if (stats[match.goalOfMatch]) stats[match.goalOfMatch].golDelPartido += 1;
  });

  Object.values(stats).forEach((s) => {
    const recent = s.last.slice(-5);
    s.streak = currentStreak(recent);
    s.winRate = pct(s.wins, s.played);
    s.goalAvg = s.played ? (s.goals / s.played).toFixed(2) : "0.00";
    s.pointsAvg = s.played ? (s.points / s.played).toFixed(2) : "0.00";
  });
  return stats;
}

function currentStreak(results) {
  if (!results.length) return "Sin partidos";
  const last = results[results.length - 1];
  let count = 0;
  for (let i = results.length - 1; i >= 0 && results[i] === last; i--) count += 1;
  return `${count}${last}`;
}

// ===== SEASON PROGRESS =====
function renderSeasonProgress(stats) {
  const el = document.getElementById("season-progress");
  if (!el) return;
  const year = Number(currentSeason);
  const yearMatches = state.matches.filter((m) => m.date.startsWith(`${year}-`));
  const sundays = sundaysOfYear(year);
  const played = new Set(yearMatches.map((m) => m.date));
  const todayIso = localIsoDate(new Date());
  const ticks = sundays.map((s) => {
    const cls = played.has(s.iso) ? "played" : s.iso <= todayIso ? "missed" : "";
    return `<i class="${cls}" title="${s.day} ${s.month}${played.has(s.iso) ? ": se jugó" : ""}"></i>`;
  }).join("");
  el.innerHTML = `
    <div class="season">
      <p class="season-label"><strong>Temporada ${year}</strong> ${played.size} de ${sundays.length} domingos jugados</p>
      <div class="season-ticks" aria-hidden="true">${ticks}</div>
    </div>
  `;
}

// ===== TABLA DE TEMPORADA =====
let selectedTablaYear = currentSeason;

function renderTablaYearOptions() {
  const select = document.getElementById("tabla-year");
  if (!select) return;
  const years = rankingYears();
  if (!years.includes(selectedTablaYear) && selectedTablaYear !== "all") selectedTablaYear = years[0] || "all";
  select.innerHTML = [
    ...years.map((y) => `<option value="${y}"${selectedTablaYear === y ? " selected" : ""}>${y}</option>`),
    `<option value="all"${selectedTablaYear === "all" ? " selected" : ""}>Todas</option>`
  ].join("");
}

function renderTabla() {
  const el = document.getElementById("tabla-content");
  if (!el) return;
  renderTablaYearOptions();
  const matches = selectedTablaYear === "all" ? state.matches : state.matches.filter((m) => m.date.startsWith(`${selectedTablaYear}-`));
  const stats = playerStats(matches);
  const rows = state.players
    .filter((p) => stats[p.id]?.played > 0)
    .map((p) => ({ p, s: stats[p.id] }))
    .sort((a, b) => b.s.points - a.s.points || b.s.wins - a.s.wins || b.s.goals - a.s.goals);

  if (!rows.length) { el.innerHTML = seasonEmpty(selectedTablaYear, "tabla"); return; }

  el.innerHTML = `
    <table class="standings-table">
      <thead>
        <tr>
          <th scope="col"><abbr title="Posición">#</abbr></th>
          <th scope="col" class="standings-name">Jugador</th>
          <th scope="col"><abbr title="Partidos jugados">PJ</abbr></th>
          <th scope="col"><abbr title="Ganados">PG</abbr></th>
          <th scope="col"><abbr title="Empatados">PE</abbr></th>
          <th scope="col"><abbr title="Perdidos">PP</abbr></th>
          <th scope="col">Goles</th>
          <th scope="col">Forma</th>
          <th scope="col">Pts</th>
        </tr>
      </thead>
      <tbody>
        ${rows.map(({ p, s }, i) => {
          const form = formPills(s.last.slice(-5));
          const maxPts = rows[0]?.s.points || 1;
          const pct = Math.round((s.points / maxPts) * 100);
          const podiumClass = i === 0 ? "rank-gold" : i === 1 ? "rank-silver" : i === 2 ? "rank-bronze" : "";
          const posClass = i === 0 ? "rank-gold-pos" : i === 1 ? "rank-silver-pos" : i === 2 ? "rank-bronze-pos" : "";
          return `
            <tr class="${podiumClass}">
              <td><span class="standings-pos ${posClass}">${i + 1}</span></td>
              <td class="standings-name"><button class="link-btn" type="button" data-open-player="${p.id}">${p.nickname}</button></td>
              <td>${s.played}</td>
              <td>${s.wins}</td>
              <td>${s.draws}</td>
              <td>${s.losses}</td>
              <td>${s.goals}</td>
              <td><div class="standings-form">${form}</div></td>
              <td>
                <div class="standings-pts-wrap">
                  <strong class="standings-pts">${s.points}</strong>
                  <div class="standings-pts-bar"><div class="standings-pts-bar-fill" style="width:${pct}%"></div></div>
                </div>
              </td>
            </tr>`;
        }).join("")}
      </tbody>
    </table>
  `;
}

// ===== RADAR CHART SVG =====
function radarChart(player) {
  const attrs = [
    { key: "pace", label: "VEL" },
    { key: "shooting", label: "TIR" },
    { key: "passing", label: "PAS" },
    { key: "dribbling", label: "REG" },
    { key: "defense", label: "DEF" },
    { key: "physical", label: "FIS" }
  ];
  const size = 160;
  const cx = size / 2, cy = size / 2, r = 60;
  const n = attrs.length;
  const angles = attrs.map((_, i) => (Math.PI * 2 * i) / n - Math.PI / 2);
  const maxVal = 99;

  const pts = (vals, scale = 1) => vals.map((v, i) => {
    const angle = angles[i];
    const len = r * scale * (v / maxVal);
    return [cx + len * Math.cos(angle), cy + len * Math.sin(angle)];
  });

  const bgLevels = [0.25, 0.5, 0.75, 1].map((scale) => {
    const polygon = angles.map((a) => `${cx + r * scale * Math.cos(a)},${cy + r * scale * Math.sin(a)}`).join(" ");
    return `<polygon class="radar-bg-poly" points="${polygon}" fill="none"/>`;
  });

  const axisLines = angles.map((a) =>
    `<line class="radar-axis" x1="${cx}" y1="${cy}" x2="${cx + r * Math.cos(a)}" y2="${cy + r * Math.sin(a)}"/>`
  );

  const values = attrs.map((a) => Number(player[a.key]) || 70);
  const fillPoints = pts(values);
  const fillPoly = fillPoints.map(([x, y]) => `${x},${y}`).join(" ");
  const dots = fillPoints.map(([x, y]) => `<circle class="radar-dot" cx="${x}" cy="${y}" r="3"/>`).join("");

  const labelPad = 18;
  const labels = attrs.map((a, i) => {
    const angle = angles[i];
    const lx = cx + (r + labelPad) * Math.cos(angle);
    const ly = cy + (r + labelPad) * Math.sin(angle);
    const val = values[i];
    return `<text class="radar-label" x="${lx}" y="${ly - 6}">${a.label}</text>
            <text class="radar-val" x="${lx}" y="${ly + 7}">${val}</text>`;
  }).join("");

  return `
    <div class="radar-wrapper">
      <span class="radar-title">Atributos</span>
      <svg class="radar-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        ${bgLevels.join("")}
        ${axisLines.join("")}
        <polygon class="radar-fill-poly" points="${fillPoly}"/>
        ${dots}
        ${labels}
      </svg>
    </div>
  `;
}

// ===== SALÓN DE LA FAMA =====
function renderHallOfFame() {
  const el = document.getElementById("leyendas-content");
  if (!el) return;
  const stats = playerStats();

  const top = (key, filter = () => true) => state.players.slice()
    .filter((p) => filter(p))
    .sort((a, b) => (stats[b.id]?.[key] || 0) - (stats[a.id]?.[key] || 0))
    .filter((p) => (stats[p.id]?.[key] || 0) > 0)
    .slice(0, 3);

  const podium = (title, players, key, unit) => `
    <section class="hof-section">
      <h3 class="hof-section-title">${title}</h3>
      ${players.length ? `<ol class="hof-podium">${players.map((p, i) => `
        <li class="hof-card place-${i + 1}" data-open-player="${p.id}">
          <span class="hof-card-rank">${i + 1}</span>
          <span class="hof-card-photo">${p.photo ? `<img ${imgAttrs(p.photo)} alt="" loading="lazy" style="object-position:${p.photoFocus || "center 22%"}">` : initials(p.nickname)}</span>
          <span class="hof-card-name">${p.nickname}</span>
          <span class="hof-card-value">${stats[p.id][key]}<small>${unit}</small></span>
        </li>`).join("")}</ol>` : empty("Sin datos todavía.")}
    </section>`;

  const mostGoalsMatch = (() => {
    let best = null;
    state.matches.forEach((m) => {
      const counts = m.scorers.reduce((acc, id) => { acc[id] = (acc[id] || 0) + 1; return acc; }, {});
      Object.entries(counts).forEach(([id, g]) => {
        if (!isGuest(id) && (!best || g > best.goals)) best = { id, goals: g, date: m.date };
      });
    });
    return best;
  })();

  const longestStreak = state.players.slice().map((p) => {
    const results = [...state.matches]
      .sort((a, b) => a.date.localeCompare(b.date))
      .filter((m) => m.teamA.includes(p.id) || m.teamB.includes(p.id))
      .map((m) => {
        const aWon = m.scoreA > m.scoreB;
        const bWon = m.scoreB > m.scoreA;
        const onA = m.teamA.includes(p.id);
        return (m.scoreA === m.scoreB) ? "E" : ((onA && aWon) || (!onA && bWon)) ? "V" : "D";
      });
    let maxW = 0, cur = 0;
    results.forEach((r) => { cur = r === "V" ? cur + 1 : 0; if (cur > maxW) maxW = cur; });
    return { p, streak: maxW };
  }).sort((a, b) => b.streak - a.streak)[0];

  const mostPlayed = state.players.slice()
    .sort((a, b) => (stats[b.id]?.played || 0) - (stats[a.id]?.played || 0))[0];

  const record = (value, name, label) => `
    <div class="hof-record">
      <span class="hof-record-value">${value}</span>
      <span class="hof-record-name">${name}</span>
      <span class="hof-record-label">${label}</span>
    </div>`;

  el.innerHTML = `
    <div class="hof-columns">
      ${podium("Más veces MVP", top("mvp"), "mvp", " MVP")}
      ${podium("Más goles", top("goals"), "goals", " goles")}
      ${podium("Mejor porcentaje de victorias", top("winRate", (p) => stats[p.id]?.played >= 10), "winRate", "%")}
    </div>
    <p class="hint">Porcentaje de victorias con un mínimo de 10 partidos jugados. Cuenta todas las temporadas.</p>
    <section class="hof-section">
      <h3 class="hof-section-title">Récords</h3>
      <div class="hof-record-grid">
        ${mostGoalsMatch ? record(mostGoalsMatch.goals, byId(mostGoalsMatch.id)?.nickname || "—", `goles en un partido, el ${formatDate(mostGoalsMatch.date)}`) : ""}
        ${longestStreak ? record(longestStreak.streak, longestStreak.p.nickname, "victorias seguidas") : ""}
        ${mostPlayed ? record(stats[mostPlayed.id]?.played, mostPlayed.nickname, "partidos jugados") : ""}
      </div>
    </section>
  `;
}

function renderAll() {
  saveState();
  renderSelects();
  renderDashboard();
  renderPlayers();
  renderMatches();
  renderCalendar();
  renderRankings();
  renderDraw();
  renderPairs();
  renderRivalries();
  renderAwards();
  renderGallery();
  renderTabla();
  renderHallOfFame();
  if (typeof renderVotacion === "function") renderVotacion();
  if (typeof renderMotm === "function") renderMotm();
  if (typeof renderCartas === "function") renderCartas();
  if (typeof renderDraft === "function") { renderDraft(); renderPartido(); }
  updateAdminVisibility();
}

function renderDashboard() {
  const year = currentSeason;
  const seasonMatches = state.matches.filter(m => m.date.startsWith(year));
  const stats = playerStats(seasonMatches);
  const totalGoals = seasonMatches.reduce((sum, m) => sum + m.scorers.length, 0);
  $("dashboard-stats").innerHTML = [
    ["partidos", seasonMatches.length],
    ["goles", totalGoals],
    ["goles por partido", seasonMatches.length ? (totalGoals / seasonMatches.length).toFixed(1).replace(".", ",") : "0"],
    ["jugadores", state.players.length]
  ].map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("");
  const started = seasonMatches.length > 0;
  $("dashboard").dataset.seasonStarted = String(started);
  if (!started) {
    const days = Math.max(0, Math.round((new Date(firstSundayOf(currentSeason) + "T12:00:00") - new Date()) / 86400000));
    $("dashboard-stats").innerHTML = [
      [days === 1 ? "día para el primer partido" : "días para el primer partido", days],
      ["domingos por jugar", sundaysOfYear(Number(currentSeason)).length],
      ["jugadores", state.players.length]
    ].map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join("");
  }

  renderSeasonProgress(stats);
  renderHomeLast();
  renderHomeTable(seasonMatches, year);
  renderTopScorer();

  const ranked = state.players
    .filter((p) => stats[p.id]?.played)
    .sort((a, b) => (stats[b.id]?.points || 0) - (stats[a.id]?.points || 0))
    .slice(0, 5);
  if ($("featured-year")) $("featured-year").textContent = year;
  $("featured-players").innerHTML = ranked.map((p) => {
    const s = stats[p.id];
    const avatar = p.photo
      ? `<img ${imgAttrs(p.photo)} alt="" loading="lazy" style="object-position:${playerPhotoFocusMap[p.id] || p.photoFocus || "center 20%"}">`
      : initials(p.nickname);
    return `<button class="featured-player-row" type="button" data-open-player="${p.id}">
        <span class="featured-player-avatar">${avatar}</span>
        <span class="featured-player-text">
          <span class="featured-player-name">${p.nickname}</span>
          <span class="featured-player-meta">${s.wins} ganados, ${s.goals} goles, ${s.points} puntos</span>
        </span>
        <span class="standings-form">${formPills(s.last.slice(-5))}</span>
        <span class="featured-player-pts" title="Puntos">${s.points}</span>
      </button>`;
  }).join("") || seasonEmpty(year, "tabla");
  renderHomeNews();
  renderHomeGallery();
}

function renderSeasonStart(el) {
  const prev = String(Number(currentSeason) - 1);
  const prevMatches = state.matches.filter((m) => m.date.startsWith(`${prev}-`));
  const s = playerStats(prevMatches);
  const active = state.players.filter((p) => s[p.id]?.played);
  const champ = active.slice().sort((a, b) => s[b.id].points - s[a.id].points || s[b.id].wins - s[a.id].wins || s[b.id].goals - s[a.id].goals)[0];
  const scorer = active.slice().sort((a, b) => s[b.id].goals - s[a.id].goals)[0];
  const mvp = active.slice().sort((a, b) => s[b.id].mvp - s[a.id].mvp || s[b.id].goals - s[a.id].goals)[0];
  const honor = (label, p, value) => p ? `
    <button class="honor" type="button" data-open-player="${p.id}">
      <span class="honor-photo">${p.photo ? `<img ${imgAttrs(p.photo)} alt="" loading="lazy" style="object-position:${p.photoFocus || "center 22%"}">` : initials(p.nickname)}</span>
      <span class="honor-text">
        <span class="honor-label">${label}</span>
        <span class="honor-name">${p.nickname}</span>
        <span class="honor-value">${value}</span>
      </span>
    </button>` : "";
  el.innerHTML = `
    <article class="season-start">
      <div class="pecheras">
        <div class="pechera pechera-blanca">
          <span class="pechera-name">${currentSeason}</span>
          <p class="pechera-result">Arranca el ${formatDate(firstSundayOf(currentSeason), true)}</p>
        </div>
        <div class="pechera pechera-negra">
          <span class="pechera-name">Medias</span>
          <p class="pechera-result">Votación abierta hasta el 10 de enero</p>
          <p class="pechera-players">Cada uno vota con su código personal los seis atributos de los demás. Los arqueros se votan aparte.</p>
          <button class="btn btn-invert small" type="button" data-tab-jump="votacion">Ir a la votación</button>
        </div>
      </div>
      ${prevMatches.length && champ ? `
      <section class="season-wrap" aria-labelledby="wrap-title">
        <div class="block-head">
          <h2 id="wrap-title">Así terminó ${prev}</h2>
          <button class="link-btn" type="button" data-season-jump="tabla:${prev}">Tabla final</button>
        </div>
        <div class="honors">
          ${honor("Campeón de la tabla", champ, `${s[champ.id].points} puntos en ${s[champ.id].played} partidos`)}
          ${honor("Goleador", scorer, `${s[scorer.id].goals} goles`)}
          ${honor("Más veces figura", mvp, `${s[mvp.id].mvp} veces`)}
        </div>
      </section>` : ""}
    </article>`;
}

function renderHomeLast() {
  const el = $("home-last");
  if (!el) return;
  if (!state.matches.some((m) => m.date.startsWith(`${currentSeason}-`))) { renderSeasonStart(el); return; }
  const last = state.matches.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last) { el.innerHTML = ""; return; }
  const side = winnerSide(last);
  const goals = teamGoals(last);
  const names = (ids) => ids.map((id) => byId(id)?.nickname).filter(Boolean);
  const scorersFor = (ids) => {
    const counts = last.scorers.filter((id) => ids.includes(id)).reduce((map, id) => { map[id] = (map[id] || 0) + 1; return map; }, {});
    return Object.entries(counts).sort((a, b) => b[1] - a[1])
      .map(([id, n]) => `${byId(id)?.nickname || "?"}${n > 1 ? ` ${n}` : ""}`).join(", ");
  };
  const team = (key, label, ids) => {
    const won = side === key;
    const list = names(ids);
    const scorers = scorersFor(ids);
    return `
      <div class="pechera pechera-${key === "A" ? "blanca" : "negra"}${won ? " won" : ""}">
        <div class="pechera-head">
          <span class="pechera-name">${label}</span>
          ${goals.ok ? `<span class="pechera-score">${key === "A" ? goals.a : goals.b}</span>` : ""}
        </div>
        <p class="pechera-result">${won ? "Ganó" : side === "draw" ? "Empató" : "Perdió"}</p>
        ${list.length ? `<p class="pechera-players">${list.join(", ")}</p>` : `<p class="pechera-players">Sin lista cargada</p>`}
        ${scorers ? `<p class="pechera-scorers"><span>Goles:</span> ${scorers}</p>` : ""}
      </div>`;
  };
  const mvp = byId(last.mvp);
  el.innerHTML = `
    <article class="last-match" data-open-match="${last.id}">
      <header class="last-match-head">
        <h2>Último domingo</h2>
        <p>${formatDate(last.date, true)}${last.venue ? `, ${last.venue}` : ""}</p>
      </header>
      <div class="pecheras">
        ${team("A", "Blanco", last.teamA)}
        ${team("B", "Negro", last.teamB)}
      </div>
      ${typeof motmHomeCta === "function" ? motmHomeCta(last) : ""}
      ${typeof cartasUltimaFecha === "function" ? cartasUltimaFecha(last) : ""}
      ${mvp ? `<p class="last-match-mvp">Figura: <strong>${mvp.nickname}</strong>${last.goalOfMatch && byId(last.goalOfMatch) ? `. Gol de la fecha: <strong>${byId(last.goalOfMatch).nickname}</strong>` : ""}</p>` : ""}
    </article>`;
}

function renderHomeTable(matches, year) {
  const el = $("home-table");
  if (!el) return;
  if ($("home-table-year")) $("home-table-year").textContent = year;
  const stats = playerStats(matches);
  const rows = state.players
    .filter((p) => stats[p.id]?.played > 0)
    .map((p) => ({ p, s: stats[p.id] }))
    .sort((a, b) => b.s.points - a.s.points || b.s.wins - a.s.wins || b.s.goals - a.s.goals)
    .slice(0, 6);
  if (!rows.length) { el.innerHTML = seasonEmpty(year, "tabla"); return; }
  el.innerHTML = `
    <table class="mini-table">
      <thead><tr><th scope="col">#</th><th scope="col" class="standings-name">Jugador</th><th scope="col"><abbr title="Partidos jugados">PJ</abbr></th><th scope="col">Forma</th><th scope="col">Pts</th></tr></thead>
      <tbody>${rows.map(({ p, s }, i) => `
        <tr>
          <td class="pos">${i + 1}</td>
          <td class="standings-name"><button class="link-btn with-avatar" type="button" data-open-player="${p.id}">${playerAvatar(p)}<span>${p.nickname}</span></button></td>
          <td>${s.played}</td>
          <td><span class="standings-form">${formPills(s.last.slice(-5))}</span></td>
          <td class="pts">${s.points}</td>
        </tr>`).join("")}
      </tbody>
    </table>`;
}

function renderTopScorer() {
  const el = document.getElementById("home-scorer");
  if (!el) return;

  const year = currentSeason;
  if ($("home-scorer-year")) $("home-scorer-year").textContent = year;
  const seasonMatches = state.matches.filter(m => m.date.startsWith(year));
  const goals = {};
  seasonMatches.forEach(m => m.scorers.filter(id => !isGuest(id)).forEach(id => { goals[id] = (goals[id] || 0) + 1; }));
  const ranked = Object.entries(goals)
    .sort((a, b) => b[1] - a[1])
    .filter(([id]) => byId(id));

  if (!ranked.length) { el.innerHTML = seasonEmpty(year, "rankings"); return; }

  const [playerId, goalCount] = ranked[0];
  const player = byId(playerId);
  const photo = player.featurePhoto || playerPhotoMap[playerId];
  const maxGoals = ranked[0][1];
  const listRows = ranked.slice(1, 8).map(([id, g], i) => {
    const p = byId(id);
    const barPct = Math.round((g / maxGoals) * 100);
    return `
      <li class="scorer-row">
        <span class="scorer-pos">${i + 2}</span>
        <button class="scorer-name link-btn with-avatar" type="button" data-open-player="${id}">${playerAvatar(p)}<span>${p.nickname}</span></button>
        <span class="scorer-bar-wrap" aria-hidden="true"><span class="scorer-bar" style="width:${barPct}%"></span></span>
        <span class="scorer-goals">${g}</span>
      </li>`;
  }).join("");

  el.innerHTML = `
    <div class="scorer-leader">
      <button class="scorer-leader-photo" type="button" data-open-player="${playerId}" aria-label="Ver ficha de ${player.nickname}">
        ${photo ? `<img ${imgAttrs(photo)} alt="" loading="lazy">` : initials(player.nickname)}
      </button>
      <div class="scorer-leader-text">
        <span class="scorer-leader-goals">${goalCount}</span>
        <span class="scorer-leader-name">${player.nickname}</span>
        <span class="muted">goles en ${year}</span>
        <button class="photo-upload-btn link-btn" type="button" data-upload-scorer-photo="${playerId}" data-admin-only>Cambiar foto</button>
      </div>
    </div>
    <ol class="scorer-list" start="2">${listRows}</ol>`;
}

function renderHomeNews() {
  const el = document.getElementById("home-news");
  if (!el) return;

  const sorted = state.matches.slice().sort((a, b) => b.date.localeCompare(a.date));
  const featured = sorted.find(m => m.newsText && m.newsText.trim())
    || sorted.find(m => m.mvp);

  if (!featured) { el.innerHTML = empty("Todavía no hay figuras cargadas."); return; }

  const photo = featured.newsPhoto || (featured.mvp ? (mvpNewsPhotoMap[featured.mvp] || playerPhotoMap[featured.mvp]) : null);
  const player = featured.mvp ? byId(featured.mvp) : null;
  let newsText = featured.newsText || (featured.mvp ? mvpDefaultNewsText[featured.mvp] : null) || "";
  if (!newsText && player) {
    const onA = featured.teamA.includes(player.id);
    const onB = featured.teamB.includes(player.id);
    const side = winnerSide(featured);
    const goalsHere = featured.scorers.filter((id) => id === player.id).length;
    const team = onA ? "Blanco" : onB ? "Negro" : "";
    const result = !team ? "" : side === "draw" ? `Empató con ${team}` : (side === "A") === onA ? `Ganó con ${team}` : `Perdió con ${team}`;
    const goalsText = goalsHere ? `${goalsHere === 1 ? "metió un gol" : `metió ${goalsHere} goles`}` : "";
    newsText = [result, goalsText].filter(Boolean).join(" y ");
    newsText = newsText ? `${newsText} y fue la figura del domingo.` : "Fue la figura del domingo.";
  }

  el.innerHTML = `
    <article class="news">
      <div class="news-photo">
        ${photo ? `<img ${imgAttrs(photo)} alt="${player?.nickname || "Figura de la fecha"}" loading="lazy">` : `<span class="news-photo-empty">${player ? initials(player.nickname) : ""}</span>`}
      </div>
      <div class="news-body">
        <p class="news-date">${formatDate(featured.date, true)}</p>
        ${player ? `<h3 class="news-name"><button class="link-btn" type="button" data-open-player="${player.id}">${player.nickname}</button></h3>` : ""}
        ${newsText ? `<p class="news-text">${newsText}</p>` : ""}
        <button class="photo-upload-btn link-btn" type="button" data-upload-news-photo="${featured.id}" data-admin-only>Cambiar foto</button>
      </div>
    </article>`;
}

function renderHomeGallery() {
  const selected = [...(state.galleryUploads || []), ...galleryImages].slice(0, 6);
  $("home-gallery-carousel").innerHTML = selected.map((src, index) => `
    <figure class="photo-strip-item">
      <img ${imgAttrs(src)} alt="Foto del grupo ${index + 1}" loading="lazy" data-lightbox-src="${src}">
    </figure>
  `).join("");
}

function startGalleryTimer() {
  if (galleryTimer) return;
  galleryTimer = setInterval(() => {
    gallerySlideIndex += 1;
    renderHomeGallery();
  }, 10000);
}

const positionShort = { goalkeeper: "ARQ", field: "JUG" };
const playerTagOptions = ["Defensor","Goleador","Toda la cancha","Lateral / extremo","Creador de juego","Enérgico","Corredor","Posicional","Confiable","9 de área","Comodín","Recuperador","Asistidor","Regateador","Buen posicionamiento","Líder"];
const keeperTagOptions = ["Atajador","Buenos reflejos","Buen juego con los pies","Seguro en las salidas","Buen posicionamiento","Confiable","Líder"];
function playerTagsHtml(p) {
  const tags = (Array.isArray(p.tags) ? p.tags : []).filter(t => [...playerTagOptions,...keeperTagOptions].includes(t));
  return tags.length ? `<div class="player-tags">${tags.map(t => `<span>${t}</span>`).join("")}</div>` : "";
}

// Nombre corto para la carta: el apodo entre comillas si lo hay, si no el apellido.
function cardName(p) {
  const name = p.nickname || "";
  if (p.guest) return name;
  const quoted = name.match(/"([^"]+)"/);
  if (quoted) return quoted[1];
  const words = name.replace(/,/g, "").trim().split(/\s+/);
  return words.length > 1 ? words.slice(0, -1).join(" ") : name;
}

function fifaCard(p, { interactive = true, carta = "" } = {}) {
  // carta: "" usa la que tenga puesta, "base" ninguna, o el tipo que se pida (heroe, if, mes...).
  const tipo = carta === "base" || typeof cartaActiva !== "function" ? "" : carta || cartaActiva(p.id)?.tipo || "";
  const suma = tipo ? CARTAS[tipo].suma : 0;
  const tono = cardVisualClass(p);
  const insignia = !tipo || CARTAS_IF.includes(tipo);
  const plus = (v) => Math.min(99, Number(v) + suma);
  const positions = playerPositions(p);
  const pos = p.guest ? "INV" : positionShort[positions[0]] || "JUG";
  const isKeeper = positions[0] === "goalkeeper" || p.position === "Arquero";
  const stats = isKeeper
    ? [["EST", p.pace], ["REF", p.shooting], ["SAQ", p.passing], ["MAN", p.dribbling], ["POS", p.defense], ["ACH", p.physical]]
    : [["RIT", p.pace], ["TIR", p.shooting], ["PAS", p.passing], ["REG", p.dribbling], ["DEF", p.defense], ["FIS", p.physical]];
  const attrs = interactive ? `data-open-player="${p.id}" tabindex="0" role="button" aria-label="${p.nickname}, media ${plus(rating(p))}, ${playerPositionSummary(p)}${tipo ? `, carta ${CARTAS[tipo].nombre}` : ""}. Ver ficha"` : "";
  return `
    <article class="fut ${tono}${tipo ? ` especial carta-${tipo}" style="${cartaEstilo(tipo)}` : ""}" ${attrs}>
      ${tipo ? cartaFondo(tipo) : ""}
      <div class="fut-top">
        <span class="fut-rating">${plus(rating(p))}</span>
        <span class="fut-pos">${pos}</span>
        ${insignia ? `<img class="fut-badge" src="assets/logo/movimiento-balon.webp" alt="" loading="lazy">` : `<span class="fut-suma">${cartaTexto(suma)}</span>`}
      </div>
      <div class="fut-photo">${p.photo ? `<img ${imgAttrs(p.photo)} alt="" loading="lazy" style="object-position:${p.photoFocus || "center 22%"}">` : `<span>${initials(p.nickname)}</span>`}</div>
      <h3 class="fut-name">${cardName(p)}</h3>
      <dl class="fut-stats">${stats.map(([k, v]) => `<div><dd>${plus(v)}</dd><dt>${k}</dt></div>`).join("")}</dl>
      ${tipo ? cartaFrente(tipo) : tono === "gold" ? '<span class="fut-tipo">Oro</span>' : ""}
    </article>`;
}

function renderPlayers() {
  const sorted = state.players.slice().sort((a, b) => mediaCarta(b) - mediaCarta(a) || a.nickname.localeCompare(b.nickname));
  $("player-cards").innerHTML = sorted.map((p) => `
    <div class="fut-slot">
      ${fifaCard(p)}
      ${playerTagsHtml(p)}
      <div class="card-actions" data-admin-only>
        <button class="link-btn" type="button" data-edit-player="${p.id}">Editar</button>
        <button class="link-btn danger" type="button" data-delete-player="${p.id}">Eliminar</button>
      </div>
    </div>
  `).join("") || empty("No hay jugadores. Empezá cargando el plantel.");
}

function cardVisualClass(player) {
  return player.guest ? "guest" : player.cardStyle === "legend" ? "legend" : cardTier(player);
}

function cardRoleLabel(player) {
  return player.cardStyle === "legend" ? "Leyenda" : playerPositionSummary(player);
}

function cardTier(player) {
  const value = rating(player);
  if (value < 79) return "silver";
  return "gold";
}

function attributeGrid(player) {
  const labels = player.position === "Arquero"
    ? [["EST", "Estirada", player.pace], ["REF", "Reflejos", player.shooting], ["SAQ", "Saque", player.passing], ["MAN", "Mano", player.dribbling], ["POS", "Posicionamiento", player.defense], ["FIS", "Físico", player.physical]]
    : [["RIT", "Ritmo", player.pace], ["TIR", "Tiro", player.shooting], ["PAS", "Pase", player.passing], ["REG", "Regate", player.dribbling], ["DEF", "Defensa", player.defense], ["FIS", "Físico", player.physical]];
  return `<dl class="attrs">${labels.map(([abbr, name, value]) => `<div><dt><abbr title="${name}">${abbr}</abbr></dt><dd>${value}</dd></div>`).join("")}</dl>`;
}

function renderMatches() {
  $("match-list").innerHTML = state.matches.slice().sort((a, b) => b.date.localeCompare(a.date)).map(matchRow).join("") || empty("No hay partidos cargados.");
}

function matchRow(m) {
  const names = (ids) => ids.map((id) => byId(id)?.nickname || "Jugador eliminado").join(", ");
  const side = winnerSide(m);
  const goals = teamGoals(m);
  const mvp = byId(m.mvp)?.nickname;
  const gdp = m.goalOfMatch ? byId(m.goalOfMatch)?.nickname : "";
  const team = (key, label, ids) => `
    <div class="sheet-team ${key === "A" ? "blanca" : "negra"}${side === key ? " won" : ""}">
      <p class="sheet-team-name">${label}${goals.ok ? ` <span class="sheet-score">${key === "A" ? goals.a : goals.b}</span>` : ""}${side === key ? ` <span class="sheet-win">ganó</span>` : ""}</p>
      <p class="sheet-players">${names(ids) || "Sin lista cargada"}</p>
    </div>`;
  return `
    <article class="match-card" data-open-match="${m.id}" tabindex="0" role="button" aria-label="Ver partido del ${formatDate(m.date, true)}">
      <div class="match-card-date">
        <span class="match-day">${Number(m.date.slice(8, 10))}</span>
        <span class="match-month">${monthShort[Number(m.date.slice(5, 7)) - 1]} ${m.date.slice(0, 4)}</span>
      </div>
      <div class="match-card-main">
        <div class="sheet">
          ${team("A", "Blanco", m.teamA)}
          ${team("B", "Negro", m.teamB)}
        </div>
        <p class="match-meta">
          ${side === "draw" ? "<strong>Empate.</strong> " : ""}Goles: ${scorerSummaryText(m.scorers)}${mvp ? `. Figura: <strong>${mvp}</strong>` : ""}${gdp ? `. Gol de la fecha: ${gdp}` : ""}${m.venue && m.venue !== "Brown" ? `. ${m.venue}` : ""}
        </p>
        ${m.comment ? `<p class="match-comment">${m.comment}</p>` : ""}
        <div class="match-actions" data-admin-only>
          <button class="link-btn" type="button" onclick="event.stopPropagation(); editMatch('${m.id}')">Editar</button>
          <button class="link-btn danger" type="button" onclick="event.stopPropagation(); deleteMatch('${m.id}')">Eliminar</button>
        </div>
      </div>
    </article>
  `;
}

function matchOutcome(match) {
  if (match.scoreA > match.scoreB) return "Ganó Blanco";
  if (match.scoreB > match.scoreA) return "Ganó Negro";
  return "Empate";
}

function outcomeToScore(outcome) {
  if (outcome === "A") return { scoreA: 1, scoreB: 0 };
  if (outcome === "B") return { scoreA: 0, scoreB: 1 };
  return { scoreA: 0, scoreB: 0 };
}

function scorerSummaryText(ids) {
  if (!ids.length) return "sin cargar";
  const counts = ids.reduce((map, id) => {
    const name = byId(id)?.nickname || "Jugador eliminado";
    map[name] = (map[name] || 0) + 1;
    return map;
  }, {});
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([name, count]) => `${name}${count > 1 ? ` ${count}` : ""}`).join(", ");
}

function renderRankings() {
  renderRankingYearOptions();
  const matches = rankingMatches();
  const stats = playerStats(matches);
  const rows = state.players.map((p) => ({ p, s: stats[p.id], rating: rating(p), streakScore: streakScore(stats[p.id].streak) }));
  const boards = [
    ["Goles", "goals"], ["Veces figura", "mvp"], ["Gol de la fecha", "golDelPartido"], ["Victorias", "wins"],
    ["Porcentaje de victorias", "winRate", "%", "winRate"], ["Puntos", "points", "", "points"], ["Puntos por partido", "pointsAvg"],
    ["Partidos jugados", "played"], ["Racha actual", "streak", "", "streakScore"], ["Goles por partido", "goalAvg"], ["Media de la carta", "rating"]
  ];
  if (!matches.length) { $("ranking-grid").innerHTML = seasonEmpty(selectedRankingYear, "rankings"); return; }
  $("ranking-grid").innerHTML = boards.map(([title, key, suffix = "", sortKey = key]) => rankCard(title, rows, key, suffix, sortKey)).join("");
}

function rankingYears() {
  return [...new Set([currentSeason, ...state.matches.map((match) => match.date.slice(0, 4))])].sort((a, b) => b.localeCompare(a));
}

function latestSeason() {
  return currentSeason;
}

function normalizeSeason(value) {
  if (value === "all") return "all";
  return rankingYears().includes(value) ? value : currentSeason;
}

function seasonMatches(value) {
  const season = normalizeSeason(value);
  if (season === "all") return state.matches;
  return state.matches.filter((match) => match.date.startsWith(`${season}-`));
}

function seasonLabel(value) {
  const season = normalizeSeason(value);
  return season === "all" ? "Todas" : season;
}

function seasonOptionsHtml(selected) {
  return [
    ...rankingYears().map((year) => `<option value="${year}"${selected === year ? " selected" : ""}>${year}</option>`),
    `<option value="all"${selected === "all" ? " selected" : ""}>Todas</option>`
  ].join("");
}

function renderSeasonOptions(id, selected) {
  const select = $(id);
  const season = normalizeSeason(selected);
  if (select) select.innerHTML = seasonOptionsHtml(season);
  return season;
}

function renderPairsSeasonOptions() {
  const select = $("pairs-season");
  const years = rankingYears();
  if (!years.includes(selectedPairsSeason) && selectedPairsSeason !== "all") selectedPairsSeason = years[0] || "all";
  select.innerHTML = [
    ...years.map((year) => `<option value="${year}"${selectedPairsSeason === year ? " selected" : ""}>${year}</option>`),
    `<option value="all"${selectedPairsSeason === "all" ? " selected" : ""}>Todas</option>`
  ].join("");
}

function pairsSeasonMatches() {
  if (selectedPairsSeason === "all") return state.matches;
  return state.matches.filter((match) => match.date.startsWith(`${selectedPairsSeason}-`));
}

function pairsMinimumPlayed() {
  return selectedPairsSeason === "all" ? 8 : 3;
}

function renderRankingYearOptions() {
  const years = rankingYears();
  if (!years.includes(selectedRankingYear) && selectedRankingYear !== "all") selectedRankingYear = years[0] || "all";
  $("ranking-year").innerHTML = [
    ...years.map((year) => `<option value="${year}"${selectedRankingYear === year ? " selected" : ""}>${year}</option>`),
    `<option value="all"${selectedRankingYear === "all" ? " selected" : ""}>Todos</option>`
  ].join("");
}

function rankingMatches() {
  if (selectedRankingYear === "all") return state.matches;
  return state.matches.filter((match) => match.date.startsWith(`${selectedRankingYear}-`));
}

function renderCalendar() {
  $("calendar-year").textContent = calendarYear;
  const sundays = sundaysOfYear(calendarYear);
  const matchesByDate = state.matches.reduce((map, match) => {
    map[match.date] = map[match.date] || [];
    map[match.date].push(match);
    return map;
  }, {});
  if (!selectedCalendarDate && sundays.length) {
    selectedCalendarDate = nextSundayWithMatch(matchesByDate) || sundays[0].iso;
  }
  $("calendar-grid").innerHTML = sundays.map((day) => {
    const matches = matchesByDate[day.iso] || [];
    return `
      <button class="sunday-card ${matches.length ? `has-match win-${winnerSide(matches[0])}` : ""} ${selectedCalendarDate === day.iso ? "active" : ""}" type="button" data-calendar-date="${day.iso}" aria-label="${day.day} ${day.month}${matches.length ? `, ${matchOutcome(matches[0])}` : ", sin partido"}">
        <span>${day.month}</span>
        <strong>${day.day}</strong>
      </button>
    `;
  }).join("");
  renderCalendarDetail(matchesByDate[selectedCalendarDate] || [], selectedCalendarDate);
}

function sundaysOfYear(year) {
  const date = new Date(year, 0, 1);
  const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  while (date.getDay() !== 0) date.setDate(date.getDate() + 1);
  const sundays = [];
  while (date.getFullYear() === year) {
    sundays.push({
      iso: localIsoDate(date),
      day: date.getDate(),
      month: monthNames[date.getMonth()]
    });
    date.setDate(date.getDate() + 7);
  }
  return sundays;
}

function localIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function nextSundayWithMatch(matchesByDate) {
  const dates = Object.keys(matchesByDate).filter((date) => date.startsWith(String(calendarYear))).sort();
  return dates[0] || null;
}

function renderCalendarDetail(matches, date) {
  if (!date) {
    $("calendar-detail").innerHTML = empty("Selecciona un domingo.");
    return;
  }
  if (!matches.length) {
    $("calendar-detail").innerHTML = `<p><strong>${formatDate(date, true)}</strong>. No hay partido cargado.</p>`;
    return;
  }
  $("calendar-detail").innerHTML = `<p><strong>${formatDate(date, true)}</strong>. ${matchOutcome(matches[0])}. <button class="link-btn" type="button" data-open-match="${matches[0].id}">Ver partido</button></p>`;
}

function openMatchModal(match) {
  $("match-modal-content").innerHTML = calendarMatchDetail(match);
  $("match-modal").classList.remove("hidden");
}

function closeMatchModal() {
  $("match-modal").classList.add("hidden");
  clearInterval(playerGalleryTimer);
}

function playerNamesList(ids) {
  return ids.map((id) => byId(id)?.nickname || "Jugador eliminado");
}

function calendarMatchDetail(match) {
  const side = winnerSide(match);
  const goals = teamGoals(match);
  const team = (key, label, ids) => {
    const list = playerNamesList(ids).map((name) => `<li>${name}</li>`).join("") || "<li>Sin jugadores cargados</li>";
    const scorers = match.scorers.filter((id) => ids.includes(id));
    return `
      <div class="pechera pechera-${key === "A" ? "blanca" : "negra"}${side === key ? " won" : ""}">
        <div class="pechera-head">
          <span class="pechera-name">${label}</span>
          ${goals.ok ? `<span class="pechera-score">${key === "A" ? goals.a : goals.b}</span>` : ""}
        </div>
        <p class="pechera-result">${side === key ? "Ganó" : side === "draw" ? "Empató" : "Perdió"}</p>
        <ul class="pechera-list">${list}</ul>
        ${scorers.length ? `<p class="pechera-scorers"><span>Goles:</span> ${scorerSummaryText(scorers)}</p>` : ""}
      </div>`;
  };
  return `
    <section class="match-detail">
      <p class="modal-kicker">${formatDate(match.date, true)}${match.venue ? `, ${match.venue}` : ""}</p>
      <h2 id="modal-title">${matchOutcome(match)}</h2>
      <div class="pecheras">
        ${team("A", "Blanco", match.teamA)}
        ${team("B", "Negro", match.teamB)}
      </div>
      <dl class="match-facts">
        <div><dt>Figura</dt><dd>${byId(match.mvp)?.nickname || "Sin cargar"}</dd></div>
        ${match.goalOfMatch ? `<div><dt>Gol de la fecha</dt><dd>${byId(match.goalOfMatch)?.nickname || "—"}</dd></div>` : ""}
        ${match.scorers.length ? "" : `<div><dt>Goles</dt><dd>Sin cargar</dd></div>`}
      </dl>
      ${match.comment ? `<p class="match-comment">${match.comment}</p>` : ""}
    </section>
  `;
}

function scorerPills(ids) {
  if (!ids.length) return `<span class="modal-pill">Sin goles cargados</span>`;
  const counts = ids.reduce((map, id) => {
    const name = byId(id)?.nickname || "Jugador eliminado";
    map[name] = (map[name] || 0) + 1;
    return map;
  }, {});
  return Object.entries(counts)
    .map(([name, count]) => `<span class="modal-pill">${name}${count > 1 ? ` x${count}` : ""}</span>`)
    .join("");
}

function rankCard(title, rows, key, suffix = "", sortKey = key) {
  const sorted = rows.slice().sort((a, b) => Number(b.s[sortKey] ?? b[sortKey] ?? 0) - Number(a.s[sortKey] ?? a[sortKey] ?? 0));
  const fmt = (row) => `${String(row.s[key] ?? row[key]).replace(/^(\d+)\.(\d+)$/, "$1,$2")}${suffix}`;
  const lead = sorted[0];
  return `<article class="rank-card"><h3>${title}</h3>
    ${lead ? `<button class="rank-lead" type="button" data-open-player="${lead.p.id}">
      ${playerAvatar(lead.p, "lg")}
      <span class="rank-lead-name">${lead.p.nickname}</span>
      <span class="rank-lead-value">${fmt(lead)}</span>
    </button>` : ""}
    <ol class="rank-list" start="2">${sorted.slice(1, 8).map((row) => {
    const playedInfo = (key === "winRate" || key === "points") ? ` <small>${row.s.played} PJ</small>` : "";
    return `<li class="rank-line"><button class="link-btn" type="button" data-open-player="${row.p.id}">${row.p.nickname}</button><strong>${fmt(row)}${playedInfo}</strong></li>`;
  }).join("")}</ol></article>`;
}

function streakScore(streak) {
  if (!streak || streak === "Sin partidos") return 0;
  const result = streak.slice(-1);
  const count = Number(streak.slice(0, -1)) || 0;
  return result === "V" ? count : result === "E" ? -count : -count * 2;
}

function renderDraw() {
  $("confirmed-list").innerHTML = state.players.map((p) => `
    <label class="check-tile"><input type="checkbox" value="${p.id}"><span class="check-name">${p.nickname}</span><span class="check-meta">${mediaCarta(p)}, ${playerPositionSummary(p)}</span></label>
  `).join("") || empty("Primero carga jugadores.");
  updateDrawCounter();
}

function generateTeams() {
  const selected = [...document.querySelectorAll("#confirmed-list input:checked")].map((i) => byId(i.value)).filter(Boolean);
  if (selected.length > 14) return alert("El maximo para sortear es de 14 jugadores.");
  if (selected.length < 2) return alert("Necesitas al menos 2 jugadores confirmados.");
  const keeperTotal = selected.filter((p) => p.position === "Arquero").length;
  const { teamA, teamB } = bestTeamSplit(selected);
  pendingDraw = { teamA: teamA.map((p) => p.id), teamB: teamB.map((p) => p.id) };
  renderDrawResult(keeperTotal);
  $("draw-actions").classList.remove("hidden");
}

function renderDrawResult(keeperTotal) {
  if (!pendingDraw) return;
  const kTotal = keeperTotal !== undefined ? keeperTotal : pendingDraw.teamA.concat(pendingDraw.teamB)
    .map((id) => byId(id)).filter((p) => p && p.position === "Arquero").length;
  const teamA = pendingDraw.teamA.map((id) => byId(id)).filter(Boolean);
  const teamB = pendingDraw.teamB.map((id) => byId(id)).filter(Boolean);
  const publicBoxes = [
    teamBox("Equipo Blanco", teamA, kTotal, "teamA"),
    teamBox("Equipo Negro", teamB, kTotal, "teamB")
  ].join("");
  const adminBoxes = isAdmin() ? `<div class="admin-draw-view"><p class="admin-draw-note">Vista admin, con medias internas. Arrastrá un jugador sobre otro para cambiarlos.</p>${[
    teamBox("Equipo Blanco", teamA, kTotal, "", true),
    teamBox("Equipo Negro", teamB, kTotal, "", true)
  ].join("")}</div>` : "";
  $("draw-result").innerHTML = publicBoxes + adminBoxes;
  if (isAdmin()) initDrawDragDrop();
}

function reshuffleTeams() {
  if (!pendingDraw) return;
  const allIds = [...pendingDraw.teamA, ...pendingDraw.teamB];
  const allPlayers = allIds.map((id) => byId(id)).filter(Boolean);
  const keeperTotal = allPlayers.filter((p) => p.position === "Arquero").length;
  const stats = playerStats();
  const targetA = Math.ceil(allPlayers.length / 2);
  const targetB = Math.floor(allPlayers.length / 2);
  const keepers = allPlayers.filter((p) => p.position === "Arquero");
  const currentSet = new Set([...pendingDraw.teamA].sort().join("|") + "|" + [...pendingDraw.teamB].sort().join("|"));

  // Collect candidates that differ by ~3 swaps (2-4 players changed per team)
  let candidates = [];
  for (let mask = 1; mask < (1 << allPlayers.length) - 1; mask += 1) {
    const teamA = [];
    const teamB = [];
    allPlayers.forEach((p, i) => ((mask >> i) & 1 ? teamA : teamB).push(p));
    if (![targetA, targetB].includes(teamA.length)) continue;
    if (keepers.length === 2 && Math.abs(keeperCount(teamA) - keeperCount(teamB)) !== 0) continue;
    // Count how many players moved vs current draw
    const changedA = teamA.filter((p) => !pendingDraw.teamA.includes(p.id)).length;
    if (changedA < 2 || changedA > 4) continue;
    const key = [...teamA.map((p) => p.id)].sort().join("|") + "|" + [...teamB.map((p) => p.id)].sort().join("|");
    if (currentSet.has(key)) continue;
    candidates.push({ teamA, teamB, score: splitScore(teamA, teamB, stats, keeperTotal) });
  }

  if (!candidates.length) {
    // Fallback: any different valid split
    for (let mask = 1; mask < (1 << allPlayers.length) - 1; mask += 1) {
      const teamA = [];
      const teamB = [];
      allPlayers.forEach((p, i) => ((mask >> i) & 1 ? teamA : teamB).push(p));
      if (![targetA, targetB].includes(teamA.length)) continue;
      if (keepers.length === 2 && Math.abs(keeperCount(teamA) - keeperCount(teamB)) !== 0) continue;
      candidates.push({ teamA, teamB, score: splitScore(teamA, teamB, stats, keeperTotal) });
    }
  }

  // Pick from top 10 candidates randomly to get variety
  candidates.sort((a, b) => a.score - b.score);
  const pool = candidates.slice(1, Math.min(11, candidates.length));
  if (!pool.length) return alert("No hay otra combinación posible con estos jugadores.");
  const pick = pool[Math.floor(Math.random() * pool.length)];
  pendingDraw = { teamA: pick.teamA.map((p) => p.id), teamB: pick.teamB.map((p) => p.id) };
  renderDrawResult(keeperTotal);
  $("draw-actions").classList.remove("hidden");
}

function initDrawDragDrop() {
  let draggedId = null;
  let draggedTeam = null;

  document.querySelectorAll("#draw-result .draw-player-row").forEach((row) => {
    row.setAttribute("draggable", "true");

    row.addEventListener("dragstart", (e) => {
      draggedId = row.dataset.playerId;
      draggedTeam = row.dataset.team;
      row.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
    });

    row.addEventListener("dragend", () => {
      row.classList.remove("dragging");
      document.querySelectorAll("#draw-result .draw-player-row").forEach((r) => r.classList.remove("drag-over"));
    });

    row.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (row.dataset.playerId !== draggedId) row.classList.add("drag-over");
    });

    row.addEventListener("dragleave", () => row.classList.remove("drag-over"));

    row.addEventListener("drop", (e) => {
      e.preventDefault();
      row.classList.remove("drag-over");
      const targetId = row.dataset.playerId;
      const targetTeam = row.dataset.team;
      if (!draggedId || draggedId === targetId) return;

      if (draggedTeam === targetTeam) {
        // Swap within same team (reorder)
        const team = pendingDraw[draggedTeam];
        const fromIdx = team.indexOf(draggedId);
        const toIdx = team.indexOf(targetId);
        if (fromIdx === -1 || toIdx === -1) return;
        team.splice(fromIdx, 1);
        team.splice(toIdx, 0, draggedId);
      } else {
        // Swap between teams
        const fromTeam = pendingDraw[draggedTeam];
        const toTeam = pendingDraw[targetTeam];
        const fromIdx = fromTeam.indexOf(draggedId);
        const toIdx = toTeam.indexOf(targetId);
        if (fromIdx === -1 || toIdx === -1) return;
        fromTeam[fromIdx] = targetId;
        toTeam[toIdx] = draggedId;
      }
      renderDrawResult();
    });
  });
}

function updateDrawCounter() {
  if (!$("draw-counter")) return;
  const selectedCount = document.querySelectorAll("#confirmed-list input:checked").length;
  $("draw-counter").textContent = `${selectedCount}/14 seleccionados`;
  $("draw-counter").classList.toggle("limit", selectedCount >= 14);
}

function enforceDrawLimit(changedInput) {
  const selectedCount = document.querySelectorAll("#confirmed-list input:checked").length;
  if (selectedCount > 14) {
    changedInput.checked = false;
    alert("Podés elegir como máximo 14 jugadores.");
  }
  updateDrawCounter();
}

function bestTeamSplit(players) {
  const stats = playerStats();
  const targetA = Math.ceil(players.length / 2);
  const targetB = Math.floor(players.length / 2);
  const keepers = players.filter((p) => p.position === "Arquero");
  let best = null;

  for (let mask = 1; mask < (1 << players.length) - 1; mask += 1) {
    const teamA = [];
    const teamB = [];
    players.forEach((player, index) => ((mask >> index) & 1 ? teamA : teamB).push(player));
    if (![targetA, targetB].includes(teamA.length)) continue;
    if (keepers.length === 2 && Math.abs(keeperCount(teamA) - keeperCount(teamB)) !== 0) continue;
    const score = splitScore(teamA, teamB, stats, keepers.length);
    if (!best || score < best.score) best = { teamA, teamB, score };
  }

  return best || fallbackTeamSplit(players);
}

function togetherHistoryPenalty(teamA, teamB) {
  const recent = [...state.matches].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  const ids = [...teamA, ...teamB].map((p) => p.id);
  const participation = {};
  const together = {};
  ids.forEach((id) => { participation[id] = 0; });
  recent.forEach((m) => {
    [m.teamA, m.teamB].forEach((team) => {
      const relevant = ids.filter((id) => team.includes(id));
      relevant.forEach((id) => participation[id]++);
      for (let i = 0; i < relevant.length; i++) {
        for (let j = i + 1; j < relevant.length; j++) {
          const key = [relevant[i], relevant[j]].sort().join("|");
          together[key] = (together[key] || 0) + 1;
        }
      }
    });
  });
  let penalty = 0;
  [teamA, teamB].forEach((team) => {
    const teamIds = team.map((p) => p.id);
    for (let i = 0; i < teamIds.length; i++) {
      for (let j = i + 1; j < teamIds.length; j++) {
        const a = teamIds[i], b = teamIds[j];
        const key = [a, b].sort().join("|");
        const togetherCount = together[key] || 0;
        const minParticipation = Math.min(participation[a] || 0, participation[b] || 0);
        penalty += togetherCount * (minParticipation / 10) * 10;
      }
    }
  });
  return penalty;
}

function splitScore(teamA, teamB, stats, keeperTotal) {
  const ratingA = adjustedTeamDrawMedia(teamA, keeperTotal);
  const ratingB = adjustedTeamDrawMedia(teamB, keeperTotal);
  const ratingDiff = Math.abs(ratingA - ratingB);
  const goalsA = teamGoalPower(teamA, stats);
  const goalsB = teamGoalPower(teamB, stats);
  const goalDiff = Math.abs(goalsA - goalsB);
  const keeperPenalty = keeperTotal >= 2 ? Math.abs(keeperCount(teamA) - keeperCount(teamB)) * 500 : 0;
  const positionPenalty = positionBalancePenalty(teamA, teamB);
  const elitePenalty = eliteBalancePenalty(teamA, teamB);
  const lowRatingPenalty = lowRatingBalancePenalty(teamA, teamB);
  const tierPenalty = ratingTierBalancePenalty(teamA, teamB);
  const neighborPenalty = ratingNeighborPenalty(teamA, teamB);
  const spreadPenalty = drawSpreadPenalty(teamA, teamB);
  const separatePairPenalty = drawSeparatePairPenalty(teamA, teamB);
  const togetherPenalty = togetherHistoryPenalty(teamA, teamB);
  const syPenalty = schneiderYavorskiPenalty(teamA, teamB);
  return ratingDiff * 25 + goalDiff * 30 + keeperPenalty + positionPenalty + elitePenalty + lowRatingPenalty + tierPenalty + neighborPenalty + spreadPenalty + separatePairPenalty + togetherPenalty + syPenalty;
}

function adjustedTeamMedia(team, keeperTotal) {
  const media = team.length ? avg(team.map(mediaCarta)) : 0;
  const oneKeeperBonus = keeperTotal === 1 && keeperCount(team) === 1 ? 2 : 0;
  return media + oneKeeperBonus;
}

const drawRatingOffsets = {
  "player-yavorski-javier": 3,
  "player-fernandez-harry-guillermo": -2,
  "player-zapana-daniel": -3,
  "player-geslao-gaston": -4,
  "player-perez-lezcano-francisco": 1,
  "player-chino": 1,
  "player-chesani-luciano": 1,
  "player-cardozo-manuel": -1,
  "player-martinez-alejandro": -1,
  "player-schneider-agustin": 3,
};

function drawRating(player) {
  return mediaCarta(player) + (drawRatingOffsets[player.id] || 0);
}

function adjustedTeamDrawMedia(team, keeperTotal) {
  const media = team.length ? avg(team.map(drawRating)) : 0;
  const oneKeeperBonus = keeperTotal === 1 && keeperCount(team) === 1 ? 2 : 0;
  return media + oneKeeperBonus;
}

function teamGoalPower(team, stats) {
  return team.reduce((sum, p) => sum + Number(stats[p.id]?.goalAvg || 0), 0);
}

function keeperCount(team) {
  return team.filter((p) => p.position === "Arquero").length;
}

function eliteCount(team) {
  return team.filter((p) => drawRating(p) >= 88).length;
}

function eliteBalancePenalty(teamA, teamB) {
  const total = eliteCount(teamA) + eliteCount(teamB);
  if (total <= 1) return 0;
  const allowedDiff = total % 2;
  const diff = Math.abs(eliteCount(teamA) - eliteCount(teamB));
  return Math.max(0, diff - allowedDiff) * 420;
}

function lowRatingCount(team) {
  return team.filter((p) => drawRating(p) < 81).length;
}

function lowRatingBalancePenalty(teamA, teamB) {
  const total = lowRatingCount(teamA) + lowRatingCount(teamB);
  if (total <= 1) return 0;
  const allowedDiff = total % 2;
  const diff = Math.abs(lowRatingCount(teamA) - lowRatingCount(teamB));
  return Math.max(0, diff - allowedDiff) * 360;
}

function ratingTier(player) {
  const value = drawRating(player);
  if (value < 79) return "low";
  if (value < 83) return "midLow";
  if (value < 88) return "midHigh";
  return "elite";
}

function ratingTierBalancePenalty(teamA, teamB) {
  const tiers = ["low", "midLow", "midHigh", "elite"];
  return tiers.reduce((sum, tier) => {
    const a = teamA.filter((p) => ratingTier(p) === tier).length;
    const b = teamB.filter((p) => ratingTier(p) === tier).length;
    const total = a + b;
    if (total <= 1) return sum;
    const allowedDiff = total % 2;
    return sum + Math.max(0, Math.abs(a - b) - allowedDiff) * 260;
  }, 0);
}

function ratingNeighborPenalty(teamA, teamB) {
  const players = [...teamA, ...teamB].slice().sort((a, b) => drawRating(a) - drawRating(b));
  const teamAIds = new Set(teamA.map((p) => p.id));
  return players.slice(0, -1).reduce((sum, player, index) => {
    const next = players[index + 1];
    const closeRating = Math.abs(drawRating(player) - drawRating(next)) <= 3;
    const sameTeam = teamAIds.has(player.id) === teamAIds.has(next.id);
    return sum + (closeRating && sameTeam ? 90 : 0);
  }, 0);
}

function spreadGroupCount(team) {
  return team.filter((p) => drawSpreadIds.has(p.id)).length;
}

function drawSpreadPenalty(teamA, teamB) {
  const sameTeamPairs = (count) => (count * (count - 1)) / 2;
  return (sameTeamPairs(spreadGroupCount(teamA)) + sameTeamPairs(spreadGroupCount(teamB))) * 320;
}

function drawSeparatePairPenalty(teamA, teamB) {
  const sameA = [...drawSeparatePairIds].every((id) => teamA.some((p) => p.id === id));
  const sameB = [...drawSeparatePairIds].every((id) => teamB.some((p) => p.id === id));
  return sameA || sameB ? 260 : 0;
}

function schneiderYavorskiPenalty(teamA, teamB) {
  const ids = ["player-schneider-agustin", "player-yavorski-javier"];
  const togetherA = ids.every((id) => teamA.some((p) => p.id === id));
  const togetherB = ids.every((id) => teamB.some((p) => p.id === id));
  return togetherA || togetherB ? 9999 : 0;
}

function positionBalancePenalty(teamA, teamB) {
  const positions = ["Arquero", "Jugador de campo"];
  return positions.reduce((sum, position) => {
    const a = teamA.filter((p) => primaryLegacyPosition(p) === position).length;
    const b = teamB.filter((p) => primaryLegacyPosition(p) === position).length;
    return sum + Math.abs(a - b) * (position === "Arquero" ? 60 : 3);
  }, 0);
}

function fallbackTeamSplit(players) {
  const sorted = players.slice().sort((a, b) => drawRating(b) - drawRating(a));
  const teamA = [];
  const teamB = [];
  sorted.forEach((player) => {
    (adjustedTeamDrawMedia(teamA, 0) <= adjustedTeamDrawMedia(teamB, 0) ? teamA : teamB).push(player);
  });
  return { teamA, teamB };
}

function teamBox(title, team, keeperTotal = 0, teamKey = "", adminView = false) {
  const ratingFn = adminView ? drawRating : rating;
  const media = team.length ? avg(team.map(ratingFn)) : 0;
  const adjusted = adminView ? avg(team.map(drawRating)) + (keeperTotal === 1 && keeperCount(team) === 1 ? 2 : 0) : adjustedTeamMedia(team, keeperTotal);
  const stats = playerStats();
  const goals = teamGoalPower(team, stats).toFixed(2).replace(".", ",");
  const tone = title.includes("Blanco") ? "blanca" : "negra";
  const rows = team.map((p) => {
    const attr = !adminView && isAdmin() && teamKey ? ` draggable="true" data-player-id="${p.id}" data-team="${teamKey}"` : "";
    return `<li class="draw-player-row"${attr}><span>${p.nickname}</span><small>${ratingFn(p)}, ${playerPositionSummary(p)}</small></li>`;
  }).join("");
  return `<article class="team-box pechera-${tone}${adminView ? " team-box--admin" : ""}">
    <h3>${title.replace("Equipo ", "")}</h3>
    <dl class="team-box-stats">
      <div><dt>Media</dt><dd>${media}</dd></div>
      ${adjusted !== media ? `<div><dt>Ajustada</dt><dd>${adjusted}</dd></div>` : ""}
      <div><dt>Goles por partido</dt><dd>${goals}</dd></div>
    </dl>
    <ol class="team-box-list">${rows}</ol>
  </article>`;
}

function renderPairs() {
  renderPairsSeasonOptions();
  const minimum = pairsMinimumPlayed();
  const pairs = pairStats(pairsSeasonMatches()).filter((pair) => pair.played >= minimum);
  if ($("pairs-min")) $("pairs-min").textContent = minimum;
  if (!pairsSeasonMatches().length) { $("pairs-grid").innerHTML = seasonEmpty(selectedPairsSeason, "pairs"); return; }
  $("pairs-grid").innerHTML = [
    pairCard(`Las que más ganan`, pairs.slice().sort((a, b) => b.winRate - a.winRate || b.played - a.played)),
    pairCard(`Las que menos ganan`, pairs.slice().sort((a, b) => a.winRate - b.winRate || b.played - a.played)),
    pairCard(`Las más goleadoras`, pairs.slice().sort((a, b) => b.goals - a.goals), "goals")
  ].join("");
}

function pairStats(matches = state.matches) {
  const map = new Map();
  const add = (all, match, won) => {
    const ids = all.filter((id) => !isGuest(id));
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const key = [ids[i], ids[j]].sort().join("|");
      const item = map.get(key) || { ids: key.split("|"), played: 0, wins: 0, goals: 0, matches: [] };
      const pairGoals = item.ids.map((id) => ({
        id,
        goals: match.scorers.filter((scorerId) => scorerId === id).length
      }));
      item.played += 1;
      item.wins += won ? 1 : 0;
      item.goals += pairGoals.reduce((sum, row) => sum + row.goals, 0);
      item.matches.push({
        id: match.id,
        date: match.date,
        venue: match.venue,
        won,
        scoreA: match.scoreA,
        scoreB: match.scoreB,
        side: all === match.teamA ? "A" : "B",
        goals: pairGoals
      });
      map.set(key, item);
    }
  };
  matches.forEach((m) => {
    add(m.teamA, m, m.scoreA > m.scoreB);
    add(m.teamB, m, m.scoreB > m.scoreA);
  });
  return [...map.values()].map((p) => ({ ...p, winRate: pct(p.wins, p.played) })).filter((p) => p.played);
}

function pairCard(title, pairs, metric = "winRate") {
  return `<article class="pair-board"><h3>${title}</h3><ol class="pair-list">${pairs.slice(0, 8).map((pair) => {
    const names = pair.ids.map((id) => byId(id)?.nickname || "Jugador");
    return `
      <li><button class="pair-card" type="button" data-pair-key="${pair.ids.join("|")}">
        <span class="pair-names">${names[0]} <small>y</small> ${names[1]}</span>
        <span class="pair-metrics">${metric === "goals" ? `${pair.goals} goles en ${pair.played} partidos, ${pair.winRate}% ganados` : `${pair.wins} de ${pair.played} ganados, ${pair.goals} goles`}</span>
        <span class="pair-rate">${metric === "goals" ? pair.goals : `${pair.winRate}%`}</span>
      </button></li>
    `;
  }).join("") || `<li>${empty("Sin duplas todavía.")}</li>`}</ol></article>`;
}

function openPairModal(pairKey) {
  const pair = pairStats(pairsSeasonMatches()).find((item) => item.ids.join("|") === pairKey);
  if (!pair) return;
  $("match-modal-content").innerHTML = pairDetail(pair);
  $("match-modal").classList.remove("hidden");
}

function pairDetail(pair) {
  const names = pair.ids.map((id) => byId(id)?.nickname || "Jugador");
  return `
    <section>
      <p class="modal-kicker">Dupla</p>
      <h2 id="modal-title">${names[0]} y ${names[1]}</h2>
      <dl class="match-facts">
        <div><dt>Victorias</dt><dd>${pair.winRate}%</dd></div>
        <div><dt>Ganados</dt><dd>${pair.wins} de ${pair.played}</dd></div>
        <div><dt>Goles juntos</dt><dd>${pair.goals}</dd></div>
      </dl>
      <ol class="pair-breakdown">
        ${pair.matches.slice().sort((a, b) => b.date.localeCompare(a.date)).map((match) => pairMatchDetail(match, pair.ids)).join("")}
      </ol>
    </section>
  `;
}

function pairMatchDetail(match, ids) {
  const split = match.goals.filter((row) => row.goals).map((row) => `${byId(row.id)?.nickname || "Jugador"} ${row.goals}`).join(", ");
  return `
    <li class="pair-match-card ${match.won ? "won" : ""}">
      <span class="pair-match-date">${formatDate(match.date)}</span>
      <span>${match.won ? "Ganaron" : "No ganaron"} con ${match.side === "A" ? "Blanco" : "Negro"}</span>
      <span class="muted">${split ? `Goles: ${split}` : "Sin goles"}</span>
    </li>
  `;
}

function openPlayerModal(playerId) {
  const player = byId(playerId);
  if (!player) return;
  $("match-modal-content").innerHTML = playerDetail(player);
  $("match-modal").classList.remove("hidden");
  updateAdminVisibility();
  startPlayerGalleryCarousel(player.id);
}

function playerDetail(player) {
  const season = normalizeSeason(selectedPlayerPairSeason);
  const matches = seasonMatches(season);
  const stats = playerStats(matches)[player.id];
  const positionRows = positionSuggestionRows(player);
  return `
    <section class="player-profile" data-player-profile="${player.id}">
      <div class="player-profile-hero ${cardVisualClass(player)}">
        <div class="player-profile-card">${fifaCard(player, { interactive: false })}</div>
        <div>
          <h2 id="modal-title">${player.nickname}</h2>
          <div class="player-profile-meta">
            <span class="profile-rating">${mediaCarta(player)}</span>
            <span>${playerPositionSummary(player)}</span>
            <span>${player.foot}</span>
            <label class="profile-season-filter">Stats
              <select id="profile-pair-season">
                ${seasonOptionsHtml(season)}
              </select>
            </label>
          </div>
          ${playerTagsHtml(player)}
          <button class="btn btn-line small" type="button" data-edit-player-modal="${player.id}" data-admin-only>Editar jugador</button>
        </div>
      </div>
      ${typeof cartasColeccion === "function" ? cartasColeccion(player) : ""}
      ${radarChart(player)}
      <div class="player-profile-stats">
        <article><span>Goles</span><strong>${stats.goals}</strong></article>
        <article><span>Partidos</span><strong>${stats.played}</strong></article>
        <article><span>Victorias</span><strong>${stats.winRate}%</strong></article>
        <article><span>Puntos</span><strong>${stats.points}</strong></article>
        ${stats.golDelPartido ? `<article><span>Gol de la fecha</span><strong>${stats.golDelPartido}</strong></article>` : ""}
      </div>
      ${positionRows.length ? `
        <div class="position-rating-grid">
          ${positionRows.map((row) => `
            <article>
              <span>${row.label}</span>
              <strong>${row.value}</strong>
              <small>media sugerida</small>
            </article>
          `).join("")}
        </div>
      ` : ""}
      <div class="player-detail-grid">
        ${playerPairPanel(player.id, matches, season)}
        <div class="player-side-stack">
          ${playerLastMatchesPanel(player.id, matches)}
          ${playerGalleryPanel(player)}
        </div>
      </div>
    </section>
  `;
}

function playerGalleryImages(player) {
  return normalizeGalleryList(player.gallery);
}

function playerGalleryPanel(player) {
  const images = playerGalleryImages(player);
  return `
    <article class="player-gallery-card">
      <div class="detail-card-head">
        <h3>Fotos</h3>
      </div>
      <div class="player-gallery-preview">
        ${images.length
          ? `
            <button class="gallery-nav prev" type="button" data-gallery-step="-1" aria-label="Foto anterior">&lsaquo;</button>
            <img id="player-gallery-image" src="${images[0]}" alt="Foto de ${player.nickname}" data-lightbox-src="${images[0]}">
            <button class="gallery-nav next" type="button" data-gallery-step="1" aria-label="Foto siguiente">&rsaquo;</button>
          `
          : `<div class="player-gallery-empty">Todavía no hay fotos de ${player.nickname}.</div>`}
      </div>
      <div class="player-gallery-actions">
        <span>${images.length} foto${images.length === 1 ? "" : "s"}</span>
        <div class="player-gallery-buttons">
          <button class="btn btn-line small" type="button" data-open-player-gallery="${player.id}">Ver todas</button>
          <button class="btn small" type="button" data-upload-player-gallery="${player.id}" data-admin-only>Subir fotos</button>
        </div>
      </div>
    </article>
  `;
}

function startPlayerGalleryCarousel(playerId, resetIndex = true) {
  clearInterval(playerGalleryTimer);
  if (resetIndex) playerGalleryIndex = 0;
  const player = byId(playerId);
  const images = player ? playerGalleryImages(player) : [];
  if (images.length <= 1) return;
  playerGalleryTimer = setInterval(() => {
    showPlayerGalleryImage(playerId, 1);
  }, 4000);
}

function showPlayerGalleryImage(playerId, step) {
  const player = byId(playerId);
  const images = player ? playerGalleryImages(player) : [];
  const image = $("player-gallery-image");
  if (!image || !images.length) return;
  playerGalleryIndex = (playerGalleryIndex + step + images.length) % images.length;
  image.src = images[playerGalleryIndex];
  image.dataset.lightboxSrc = images[playerGalleryIndex];
}

function stepPlayerGallery(playerId, step) {
  showPlayerGalleryImage(playerId, step);
  startPlayerGalleryCarousel(playerId, false);
}

function openPlayerGallery(playerId) {
  clearInterval(playerGalleryTimer);
  const player = byId(playerId);
  if (!player) return;
  const images = playerGalleryImages(player);
  $("match-modal-content").innerHTML = `
    <section class="player-gallery-detail">
      <div class="match-modal-head">
        <p class="modal-kicker">Fotos</p>
        <h2 id="modal-title">${player.nickname}</h2>
        <button class="btn btn-line small" type="button" data-back-player="${player.id}">Volver a la ficha</button>
      </div>
      <div class="player-gallery-grid">
        ${images.map((src, index) => `
          <figure>
            <img src="${src}" alt="${player.nickname} foto ${index + 1}" data-lightbox-src="${src}">
          </figure>
        `).join("") || empty("Todavia no hay fotos cargadas para este jugador.")}
      </div>
    </section>
  `;
  updateAdminVisibility();
}

function uploadPlayerGallery(playerId) {
  if (!requireAdmin()) return;
  pendingGalleryPlayerId = playerId;
  $("player-gallery-file").click();
}

function readGalleryFiles(files) {
  return Promise.all([...files].map((file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  })));
}

function compressImage(file, maxWidth = 800, quality = 0.82) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function addPlayerGalleryFiles(files) {
  if (!pendingGalleryPlayerId || !files?.length) return;
  const player = byId(pendingGalleryPlayerId);
  if (!player) return;
  const images = await readGalleryFiles(files);
  player.gallery = normalizeGalleryList(player.gallery).concat(images);
  saveState();
  openPlayerModal(player.id);
}

function openImageLightbox(src, alt = "Imagen ampliada") {
  $("image-lightbox-img").src = src;
  $("image-lightbox-img").alt = alt;
  $("image-lightbox").classList.remove("hidden");
}

function closeImageLightbox() {
  $("image-lightbox").classList.add("hidden");
  $("image-lightbox-img").removeAttribute("src");
}

function playerPairPanel(playerId, matches, season) {
  const pairs = pairStats(matches)
    .filter((pair) => pair.ids.includes(playerId) && pair.ids.some((id) => id !== playerId && byId(id)))
    .map((pair) => ({ ...pair, teammateId: pair.ids.find((id) => id !== playerId) }));
  const best = pairs.slice().sort((a, b) => b.winRate - a.winRate || b.wins - a.wins || b.played - a.played).slice(0, 5);
  const hard = pairs.filter((pair) => pair.winRate < 50).sort((a, b) => a.winRate - b.winRate || b.played - a.played).slice(0, 4);
  return `
    <article class="player-detail-card">
      <div class="detail-card-head">
        <h3>Con quién mejor le va <small>${seasonLabel(season)}</small></h3>
      </div>
      <div class="profile-list">
        ${best.map(playerPairRow).join("") || empty("Todavia no tiene duplas cargadas.")}
      </div>
      <div class="detail-card-head compact">
        <h3>Con quién le cuesta</h3>
      </div>
      <div class="profile-list">
        ${hard.map(playerPairRow).join("") || empty("No tiene duplas complicadas cargadas.")}
      </div>
    </article>
  `;
}

function playerPairRow(pair) {
  const teammate = byId(pair.teammateId)?.nickname || "Jugador";
  return `
    <div class="player-pair-row">
      <div>
        <strong>${teammate}</strong>
        <small>${pair.wins} de ${pair.played} ganados, ${pair.goals} goles juntos</small>
      </div>
      <span>${pair.winRate}%</span>
    </div>
  `;
}

function playerLastMatchesPanel(playerId, matches) {
  const rows = matches
    .filter((match) => match.teamA.includes(playerId) || match.teamB.includes(playerId))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4);
  return `
    <article class="player-detail-card">
      <div class="detail-card-head">
        <h3>Últimos 4 partidos</h3>
      </div>
      <div class="profile-list">
        ${rows.map((match) => playerLastMatchRow(match, playerId)).join("") || empty("Todavia no jugo partidos.")}
      </div>
    </article>
  `;
}

function playerLastMatchRow(match, playerId) {
  const result = playerResult(match, playerId);
  const goals = playerGoalsInMatch(match, playerId);
  const side = match.teamA.includes(playerId) ? "Blanco" : "Negro";
  return `
    <div class="player-last-match ${result.className}">
      <div>
        <strong>${formatDate(match.date)}</strong>
        <small>Con ${side}</small>
      </div>
      <span class="result-label">${result.label}</span>
      <b>${goals ? `${goals} gol${goals === 1 ? "" : "es"}` : ""}</b>
    </div>
  `;
}

function playerResult(match, playerId) {
  const draw = match.scoreA === match.scoreB;
  const whiteWin = match.scoreA > match.scoreB;
  const blackWin = match.scoreB > match.scoreA;
  if (draw) return { label: "Empate", className: "result-draw" };
  const won = match.teamA.includes(playerId) ? whiteWin : blackWin;
  return won ? { label: "Victoria", className: "result-win" } : { label: "Derrota", className: "result-loss" };
}

function playerGoalsInMatch(match, playerId) {
  return match.scorers.filter((id) => id === playerId).length;
}

function renderRivalries() {
  selectedRivalrySeason = renderSeasonOptions("rivalry-season", selectedRivalrySeason);
  const matches = seasonMatches(selectedRivalrySeason);
  if (!matches.length) { $("rivalry-grid").innerHTML = seasonEmpty(selectedRivalrySeason, "rivalries"); return; }
  const data = rivalryStats(matches);
  $("rivalry-grid").innerHTML = [
    rivalryCard(`Los que más se cruzaron`, data.slice().sort((a, b) => b.played - a.played)),
    rivalryCard(`Lo tiene en el bolsillo`, data.slice().sort((a, b) => b.gap - a.gap)),
    keeperSlayerCard(matches)
  ].join("");
}

function rivalryStats(matches = state.matches) {
  const map = new Map();
  matches.forEach((m) => {
    m.teamA.forEach((a) => m.teamB.forEach((b) => touchRival(map, a, b, m, "A")));
    m.teamB.forEach((b) => m.teamA.forEach((a) => touchRival(map, b, a, m, "B")));
  });
  return [...map.values()].map((r) => ({ ...r, gap: r.wins - r.losses })).filter((r) => r.played);
}

function touchRival(map, player, rival, match, side) {
  if (isGuest(player) || isGuest(rival)) return;
  const key = `${player}|${rival}`;
  const won = side === "A" ? match.scoreA > match.scoreB : match.scoreB > match.scoreA;
  const lost = side === "A" ? match.scoreA < match.scoreB : match.scoreB < match.scoreA;
  const item = map.get(key) || { player, rival, played: 0, wins: 0, losses: 0, goals: 0 };
  item.played += 1;
  item.wins += won ? 1 : 0;
  item.losses += lost ? 1 : 0;
  item.goals += match.scorers.filter((id) => id === player || id === rival).length;
  map.set(key, item);
}

function rivalryCard(title, rows) {
  return `<article class="rank-card"><h3>${title}</h3><ol class="rank-list">${rows.slice(0, 8).map((r) => `
    <li class="rank-line"><span>${shortPlayerName(r.player)} <small>contra</small> ${shortPlayerName(r.rival)}<br><small>${r.played} partidos, ${r.goals} goles entre los dos</small></span><strong>${r.wins}-${r.losses}</strong></li>
  `).join("") || `<li>${empty("Sin enfrentamientos.")}</li>`}</ol></article>`;
}

function shortPlayerName(id) {
  const name = byId(id)?.nickname || "Jugador";
  if (!name.includes(",")) return name.replace(/"/g, "");
  return name.split(",")[0].trim();
}

function keeperSlayerCard(matches = state.matches) {
  const rows = goalkeeperIds.map((keeperId) => {
    const totals = {};
    matches.forEach((match) => {
      const keeperSide = match.teamA.includes(keeperId) ? "A" : match.teamB.includes(keeperId) ? "B" : null;
      if (!keeperSide) return;
      const rivalTeam = keeperSide === "A" ? match.teamB : match.teamA;
      match.scorers.forEach((scorerId) => {
        if (!rivalTeam.includes(scorerId) || isGuest(scorerId)) return;
        totals[scorerId] = (totals[scorerId] || 0) + 1;
      });
    });
    const best = Object.entries(totals).sort((a, b) => b[1] - a[1])[0];
    return {
      keeperId,
      scorerId: best?.[0] || "",
      goals: best ? best[1] : 0
    };
  });
  return `<article class="rank-card"><h3>Verdugo del arquero</h3><ol class="rank-list">${rows.map((row) => `
    <li class="rank-line"><span>${shortPlayerName(row.keeperId)}<br><small>${keeperSlayerText(row)}</small></span><strong>${row.goals ? `${row.goals} goles` : "-"}</strong></li>
  `).join("")}</ol></article>`;
}

function keeperSlayerText(row) {
  if (!keeperHasMatches(row.keeperId, seasonMatches(selectedRivalrySeason))) return "todavía no atajó";
  if (!row.scorerId) return "todavía no recibió goles";
  return `${shortPlayerName(row.scorerId)} lo tiene de hijo`;
}

function keeperHasMatches(keeperId, matches = state.matches) {
  return matches.some((match) => match.teamA.includes(keeperId) || match.teamB.includes(keeperId));
}

function renderAwards() {
  selectedAwardsSeason = renderSeasonOptions("awards-season", selectedAwardsSeason);
  const matches = seasonMatches(selectedAwardsSeason).slice().filter((m) => m.mvp).sort((a, b) => b.date.localeCompare(a.date));
  if (!matches.length) {
    $("awards-list").innerHTML = seasonEmpty(selectedAwardsSeason, "awards");
    return;
  }
  $("awards-list").innerHTML = `<ol class="mvp-grid">${matches.map((m) => {
    const p = byId(m.mvp);
    const side = m.teamA.includes(m.mvp) ? "blanca" : m.teamB.includes(m.mvp) ? "negra" : "";
    return `
    <li class="mvp-card" data-open-match="${m.id}" tabindex="0" role="button" aria-label="Ver partido del ${formatDate(m.date, true)}">
      <span class="mvp-photo ${side}">${p?.photo ? `<img ${imgAttrs(p.photo)} alt="" loading="lazy" style="object-position:${p.photoFocus || "center 22%"}">` : initials(p?.nickname || "?")}</span>
      <span class="mvp-name">${p?.nickname || "Jugador eliminado"}</span>
      <span class="mvp-date">${formatDate(m.date)}</span>
      <span class="mvp-result">${matchOutcome(m)}</span>
    </li>`;
  }).join("")}</ol>`;
}

function renderGallery() {
  const allImages = [...(state.galleryUploads || []), ...galleryImages];
  $("gallery-grid").innerHTML = allImages.map((src, index) => `
    <figure class="gallery-item">
      <img ${imgAttrs(src)} alt="Foto del grupo ${index + 1}" loading="lazy" data-lightbox-src="${src}">
    </figure>
  `).join("");
}

function renderSurvey() {
  const grid = $("survey-player-cards");
  if (!grid) return;
  grid.innerHTML = state.players
    .slice()
    .sort((a, b) => a.nickname.localeCompare(b.nickname))
    .map((player) => surveyPlayerCard(player))
    .join("") || empty("No hay jugadores activos para votar.");
  if (isAdmin()) loadSurveyResponses();
}

function surveyPlayerCard(player) {
  return `
    <button class="player-card survey-pick-card ${cardVisualClass(player)}" type="button" data-survey-player="${player.id}">
      <span class="card-watermark">MB</span>
      <div class="card-top">
        <div><div class="rating">${rating(player)}</div><strong>${cardRoleLabel(player)}</strong></div>
        <div class="avatar">${player.photo ? `<img src="${player.photo}" alt="${player.nickname}" style="--photo-focus: ${player.photoFocus || "center 22%"}">` : initials(player.nickname)}</div>
      </div>
      <h3>${player.nickname}</h3>
      ${attributeGrid(player)}
      <span class="survey-vote-cta">Votar stats</span>
    </button>
  `;
}

function openSurveyModal(playerId) {
  $("survey-player").value = playerId;
  $("survey-message").textContent = "";
  renderSurveyPlayerPreview();
  renderSurveySliders();
  $("survey-modal").classList.remove("hidden");
}

function closeSurveyModal() {
  $("survey-modal").classList.add("hidden");
}

function renderSurveyPlayerPreview() {
  const player = byId($("survey-player")?.value);
  if (!player) {
    $("survey-player-preview").innerHTML = empty("Elegí un jugador activo.");
    return;
  }
  $("survey-player-preview").innerHTML = `
    <article class="survey-player-preview ${cardVisualClass(player)}">
      <div class="avatar">${player.photo ? `<img src="${player.photo}" alt="${player.nickname}" style="--photo-focus: ${player.photoFocus || "center 22%"}">` : initials(player.nickname)}</div>
      <div>
        <strong>${player.nickname}</strong>
        <span>${rating(player)} media actual | ${cardRoleLabel(player)}</span>
      </div>
    </article>
  `;
}

function renderSurveySliders() {
  const player = byId($("survey-player")?.value);
  $("survey-sliders").innerHTML = surveyStats.map(([key, label]) => {
    const value = player ? Number(key === "overall" ? rating(player) : player[key]) || 70 : 70;
    return `
      <label class="survey-slider">
        <span>${label}</span>
        <input type="range" min="1" max="99" value="${value}" data-survey-stat="${key}">
        <strong data-survey-value="${key}">${value}</strong>
      </label>
    `;
  }).join("");
}

function updateSurveySliderValue(input) {
  const value = document.querySelector(`[data-survey-value="${input.dataset.surveyStat}"]`);
  if (value) value.textContent = input.value;
}

function surveyPayload() {
  const player = byId($("survey-player").value);
  const scores = Object.fromEntries([...document.querySelectorAll("[data-survey-stat]")].map((input) => [input.dataset.surveyStat, Number(input.value)]));
  return {
    email: $("survey-email").value.trim(),
    player_id: player.id,
    player_name: player.nickname,
    overall: scores.overall,
    pace: scores.pace,
    shooting: scores.shooting,
    passing: scores.passing,
    dribbling: scores.dribbling,
    defense: scores.defense,
    physical: scores.physical
  };
}

async function submitSurvey() {
  if (!supabaseClient) {
    $("survey-message").textContent = "Para guardar respuestas online falta Supabase.";
    return;
  }
  const { error } = await supabaseClient.from("player_surveys").insert(surveyPayload());
  if (error) {
    $("survey-message").textContent = "No pude guardar. Revisá que hayas creado la tabla player_surveys.";
    return;
  }
  $("survey-message").textContent = "Encuesta enviada. Gracias por votar.";
  $("survey-form").reset();
  closeSurveyModal();
  if (isAdmin()) loadSurveyResponses();
}

async function loadSurveyResponses() {
  if (!supabaseClient || !isAdmin() || !$("survey-results")) return;
  const { data, error } = await supabaseClient
    .from("player_surveys")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    $("survey-results").innerHTML = empty("No pude cargar respuestas. Revisá la tabla player_surveys.");
    return;
  }
  window.currentSurveyRows = data || [];
  renderSurveyResults(data || []);
}

function renderSurveyResults(rows) {
  if (!rows.length) {
    $("survey-results").innerHTML = empty("Todavía no hay respuestas.");
    return;
  }
  const groups = surveyGroups(rows);
  $("survey-results").innerHTML = `
    <div class="survey-player-group-grid">
      ${groups.map((group) => `
        <button class="survey-player-group-card" type="button" data-survey-group="${group.playerId}">
          <div>
            <strong>${group.playerName}</strong>
            <span>${group.count} voto${group.count === 1 ? "" : "s"}</span>
          </div>
          <b>${group.overall}</b>
          <small>Media sugerida</small>
        </button>
      `).join("")}
    </div>
    <div id="survey-group-detail" class="survey-group-detail">
      ${surveyGroupDetail(groups[0])}
    </div>
  `;
}

function surveyGroupDetail(group) {
  if (!group) return empty("Elegí un jugador para ver el detalle.");
  return `
    <div class="survey-group-head">
      <div>
        <p class="eyebrow">Detalle de votos</p>
        <h3>${group.playerName}</h3>
      </div>
      <span class="modal-pill">${group.count} voto${group.count === 1 ? "" : "s"}</span>
    </div>
    <div class="survey-response-list">
      ${group.rows.map((row) => `
        <article class="survey-response">
          <div class="survey-response-head">
            <div>
              <span>${row.email}</span>
              <small>${String(row.created_at || "").slice(0, 10)}</small>
            </div>
            <button class="text-btn danger" type="button" data-delete-survey="${row.id}">Borrar voto</button>
          </div>
          <div class="survey-response-stats">
            ${surveyStats.map(([key, label]) => surveyDiffPill(row, key, label)).join("")}
          </div>
        </article>
      `).join("")}
    </div>
  `;
}

function surveyDiffPill(row, key, label) {
  const player = byId(row.player_id);
  const current = player ? Number(key === "overall" ? rating(player) : player[key]) : null;
  const voted = Number(row[key]);
  const diffClass = current === null || voted === current ? "same" : voted > current ? "up" : "down";
  const text = current === null ? voted : `${current} -> ${voted}`;
  return `<span class="survey-diff ${diffClass}">${label} ${text}</span>`;
}

async function deleteSurveyVote(id) {
  if (!requireAdmin()) return;
  if (!confirm("Borrar este voto?")) return;
  const { data, error } = await supabaseClient
    .from("player_surveys")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    alert("No pude borrar el voto. Revisá la política DELETE de player_surveys.");
    return;
  }
  if (!data?.length) {
    alert("Supabase no borró el voto. Ejecutá de nuevo el SQL de player_surveys para habilitar la política DELETE.");
    return;
  }
  loadSurveyResponses();
}

function surveyGroups(rows) {
  const map = new Map();
  rows.forEach((row) => {
    const item = map.get(row.player_id) || { playerId: row.player_id, playerName: row.player_name, count: 0, overall: 0, rows: [] };
    item.count += 1;
    item.overall += Number(row.overall || 0);
    item.rows.push(row);
    map.set(row.player_id, item);
  });
  return [...map.values()]
    .map((row) => ({ ...row, overall: Math.round(row.overall / row.count) }))
    .sort((a, b) => b.overall - a.overall || b.count - a.count);
}

function renderSelects() {
  const options = state.players.map((p) => `<option value="${p.id}">${p.nickname} (${playerPositionSummary(p)})</option>`).join("")
    + guestPlayers.map((p) => `<option value="${p.id}">${p.nickname}</option>`).join("");
  // Conserva lo elegido, por si se redibuja con el formulario abierto.
  ["team-a", "team-b"].forEach((id) => { const chosen = readMulti(id); $(id).innerHTML = options; setMulti(id, chosen); });
  const keep = [$("mvp").value, $("goal-of-match").value];
  $("mvp").innerHTML = `<option value="">Sin MVP</option>${options}`;
  $("goal-of-match").innerHTML = `<option value="">Sin gol del partido</option>${options}`;
  $("mvp").value = keep[0];
  $("goal-of-match").value = keep[1];
  renderMatchForm();
}

function empty(text) {
  return `<p class="muted">${text}</p>`;
}

function readMulti(id) {
  return [...$(id).selectedOptions].map((o) => o.value);
}

function setMulti(id, values) {
  [...$(id).options].forEach((o) => o.selected = values.includes(o.value));
}

function selectedTeamForPlayer(id) {
  if (readMulti("team-a").includes(id)) return "white";
  if (readMulti("team-b").includes(id)) return "black";
  return "";
}

// ===== Cargar partido =====
let matchOutcomeManual = false; // true si el admin tocó el resultado a mano

function lastSunday() {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay());
  return localIsoDate(d);
}

function matchGoals() {
  const counts = scorerCountMap();
  const sum = (side) => readMulti(side).reduce((n, id) => n + (counts[id] || 0), 0);
  return { counts, a: sum("team-a"), b: sum("team-b") };
}

function setMatchTeams(teamA, teamB) {
  setMulti("team-a", teamA);
  setMulti("team-b", teamB);
  const counts = scorerCountMap(), active = new Set(matchPlayerIds());
  Object.keys(counts).forEach((id) => { if (!active.has(id)) delete counts[id]; });
  writeScorersFromCounts(counts);
  renderMatchForm();
}

function renderMatchForm() {
  const { counts, a, b } = matchGoals();
  const outcome = $("match-outcome");
  if (!matchOutcomeManual) outcome.value = a + b === 0 ? "" : a > b ? "A" : b > a ? "B" : "draw";
  const byName = (x, y) => x.nickname.localeCompare(y.nickname, "es");
  const chosen = matchPlayerIds();

  const confirmed = typeof partido === "undefined" ? [] : partido.rows.filter((r) => r.match_status === "confirmed");
  $("carga-sources").innerHTML = `
    ${confirmed.map((r) => `<button class="btn small" type="button" data-carga-source="draft" data-draft-id="${r.id}">Usar el partido del ${partidoDay(r.match_date)}</button>`).join("")}
    ${pendingDraw ? `<button class="btn small" type="button" data-carga-source="sorteo">Usar equipos del sorteo</button>` : ""}
    <button class="btn btn-line small" type="button" data-carga-source="lista">Pegar lista de WhatsApp</button>`;

  const free = state.players.filter((p) => !chosen.includes(p.id)).sort(byName);
  const guest = guestPlayers.find((p) => !chosen.includes(p.id));
  if (guest) free.push(guest); // siempre hay uno más para sumar
  // Con los equipos ya armados, la lista queda plegada.
  const folded = chosen.length >= 10;
  const wasOpen = $("carga-free").querySelector("details")?.open;
  $("carga-free").innerHTML = free.length ? `${folded ? `<details${wasOpen ? " open" : ""}><summary>¿Falta alguien?</summary>` : ""}
    <p class="hint">Tocá B para sumarlo a Blanco o N para sumarlo a Negro.</p>
    <ul class="carga-free">${free.map((p) => `
      <li>${playerAvatar(p)}<span>${p.nickname}</span>
        <button type="button" class="carga-b" data-carga-team="white" data-carga-id="${p.id}" aria-label="${p.nickname} a Blanco">B</button>
        <button type="button" class="carga-n" data-carga-team="black" data-carga-id="${p.id}" aria-label="${p.nickname} a Negro">N</button></li>`).join("")}</ul>${folded ? "</details>" : ""}` : "";

  const row = (p, removable) => `
    <li>${playerAvatar(p)}<span class="carga-name">${p.nickname}</span>
      <span class="carga-goals">
        <button type="button" data-goal-step="-1" data-goal-id="${p.id}" aria-label="Restar gol a ${p.nickname}"${counts[p.id] ? "" : " disabled"}>−</button>
        <b>${counts[p.id] || 0}</b>
        <button type="button" data-goal-step="1" data-goal-id="${p.id}" aria-label="Sumar gol a ${p.nickname}">+</button>
      </span>
      ${removable ? `<button type="button" class="carga-x" data-carga-team="" data-carga-id="${p.id}" aria-label="Sacar a ${p.nickname}">×</button>` : ""}</li>`;
  const team = (side, label, tone, goals) => {
    const players = readMulti(side).map(byId).filter(Boolean).sort(byName);
    return `
      <section class="carga-team pechera-${tone}">
        <header><span>${label} <small>${players.length} ${players.length === 1 ? "jugador" : "jugadores"}</small></span><b>${goals}</b></header>
        <ul>${players.map((p) => row(p, true)).join("") || `<li class="carga-empty">Todavía no hay jugadores.</li>`}</ul>
      </section>`;
  };
  // Partidos viejos: goleadores cargados sin lista de equipos.
  const loose = Object.keys(counts).filter((id) => counts[id] && !chosen.includes(id)).map(byId).filter(Boolean);
  $("carga-teams").innerHTML = team("team-a", "Blanco", "blanca", a) + team("team-b", "Negro", "negra", b)
    + (loose.length ? `<section class="carga-team carga-loose"><header><span>Goleadores sin equipo</span></header><ul>${loose.map((p) => row(p, false)).join("")}</ul></section>` : "");

  const derived = a + b === 0 ? "" : a > b ? "A" : b > a ? "B" : "draw";
  const opt = (v, label) => `<button type="button" data-carga-result="${v}" aria-pressed="${outcome.value === v}">${label}</button>`;
  $("carga-result").innerHTML = `
    <div>${opt("A", "Ganó Blanco")}${opt("draw", "Empate")}${opt("B", "Ganó Negro")}</div>
    ${derived && derived !== outcome.value ? `<p class="carga-warn">Ojo: con los goles cargados el resultado sería ${derived === "draw" ? "empate" : derived === "A" ? "Ganó Blanco" : "Ganó Negro"}. Se guarda el que marcaste.</p>` : ""}`;
}

function matchFormError(text) {
  const el = $("match-save-status");
  el.textContent = text;
  el.classList.toggle("hidden", !text);
}

function setPlayerTeam(id, team) {
  const teamA = $("team-a").querySelector(`option[value="${id}"]`);
  const teamB = $("team-b").querySelector(`option[value="${id}"]`);
  if (!teamA || !teamB) return;
  teamA.selected = team === "white";
  teamB.selected = team === "black";
  const activePlayers = new Set(matchPlayerIds());
  const counts = scorerCountMap();
  Object.keys(counts).forEach((playerId) => {
    if (!activePlayers.has(playerId)) delete counts[playerId];
  });
  writeScorersFromCounts(counts);
  renderMatchForm();
}

function scorerIdsFromField() {
  return parsePlayerList($("scorers").value);
}

function scorerCountMap() {
  return scorerIdsFromField().reduce((map, id) => {
    map[id] = (map[id] || 0) + 1;
    return map;
  }, {});
}

function writeScorersFromCounts(counts) {
  const ids = Object.entries(counts).flatMap(([id, count]) => Array.from({ length: Number(count) || 0 }, () => id));
  $("scorers").value = namesFromIds(ids);
}

function matchPlayerIds() {
  return [...new Set([...readMulti("team-a"), ...readMulti("team-b")])];
}

function parsePlayerList(text) {
  return text.split(/\n|;/)
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => findPlayerByInput(name)?.id)
    .filter(Boolean);
}

function normalizeName(name) {
  return name.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/["']/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function findPlayerByInput(input) {
  const normalized = normalizeName(input);
  const exact = [...state.players, ...guestPlayers].find((p) => normalizeName(p.nickname) === normalized);
  if (exact) return exact;
  const partial = state.players.filter((p) => normalizeName(p.nickname).includes(normalized));
  return partial.length === 1 ? partial[0] : null;
}

function namesFromIds(ids) {
  return ids.map((id) => byId(id)?.nickname).filter(Boolean).join("\n");
}

function playerFromFormPreview() {
  const id = $("player-id").value || "preview";
  const isKeeper = goalkeeperIds.includes(id) || $("positionPrimary").value === "goalkeeper";
  return {
    id,
    position: isKeeper ? "Arquero" : "Jugador de campo",
    role: isKeeper ? "goalkeeper" : "field",
    positionPrimary: isKeeper ? "goalkeeper" : "field",
    positionSecondary: "",
    overall: Number($("overall").value) || 0,
    pace: Number($("pace").value) || 0,
    shooting: Number($("shooting").value) || 0,
    passing: Number($("passing").value) || 0,
    dribbling: Number($("dribbling").value) || 0,
    defense: Number($("defense").value) || 0,
    physical: Number($("physical").value) || 0
  };
}

function positionSuggestionRows(player) {
  const positions = playerPositions(player);
  if (!positions.length) return [];
  return positions.map((position) => ({
    position,
    label: positionLabel(position),
    value: suggestedRatingForPosition(player, position)
  }));
}

function updatePositionRatingSummary() {
  const summary = $("position-rating-summary");
  if (!summary) return;
  const player = playerFromFormPreview();
  updateFormStatLabels(player);
  const rows = positionSuggestionRows(player);
  if (!rows.length) {
    summary.textContent = "Elegí una posición para ver la media sugerida.";
    return;
  }
  const best = Math.max(...rows.map((row) => row.value));
  summary.innerHTML = `${rows.map((row) => `${row.label}: <strong>${row.value}</strong>`).join(", ")}. <span class="muted">Mejor sugerida: ${best}</span>`;
}

function applySuggestedRatingToForm() {
  const player = playerFromFormPreview();
  const rows = positionSuggestionRows(player);
  if (!rows.length) return;
  $("overall").value = Math.max(...rows.map((row) => row.value));
  updatePositionRatingSummary();
}

function updateFormStatLabels(player) {
  const primary = playerPositions(player)[0] || "field";
  const labels = positionRatings[primary]?.statLabels || positionRatings.field.statLabels;
  Object.entries(labels).forEach(([key, label]) => {
    const target = $(`${key}-label`);
    if (target) target.textContent = label;
  });
  const secondary = $("positionSecondary");
  if (secondary) {
    secondary.disabled = primary === "goalkeeper";
    if (primary === "goalkeeper") secondary.value = "";
  }
}

function revealPlayerForm() {
  const form = $("player-form");
  showPanel("players");
  form.classList.remove("hidden");
  form.removeAttribute("hidden");
  requestAnimationFrame(() => {
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    $("nickname").focus({ preventScroll: true });
  });
}

window.editPlayer = (id) => {
  if (!requireAdmin()) return;
  const p = byId(id);
  $("player-id").value = p.id;
  ["nickname", "foot", "photo", "cardStyle", "overall", "pace", "shooting", "passing", "dribbling", "defense", "physical"].forEach((key) => {
    $(key).value = key === "overall" ? rating(p) : p[key];
  });
  $("positionPrimary").value = playerPositions(p)[0] || "field";
  $("positionSecondary").value = playerPositions(p)[1] || "";
  $("applySuggestedRating").checked = false;
  $("playerAliases").value = (p.aliases || []).join("\n");
  $("playerGallery").value = normalizeGalleryList(p.gallery).join("\n");
  updatePositionRatingSummary();
  revealPlayerForm();
};

window.deletePlayer = (id) => {
  if (!requireAdmin()) return;
  if (!confirm("Eliminar este jugador tambien lo quita de futuros calculos visibles.")) return;
  state.players = state.players.filter((p) => p.id !== id);
  renderAll();
};

window.editMatch = (id) => {
  if (!requireAdmin()) return;
  const m = state.matches.find((match) => match.id === id);
  $("match-id").value = m.id;
  $("match-date").value = m.date;
  $("venue").value = m.venue;
  $("match-outcome").value = m.scoreA > m.scoreB ? "A" : m.scoreB > m.scoreA ? "B" : "draw";
  $("mvp").value = m.mvp;
  $("goal-of-match").value = m.goalOfMatch || "";
  $("newsText").value = m.newsText || "";
  $("comment").value = m.comment;
  setMulti("team-a", m.teamA);
  setMulti("team-b", m.teamB);
  $("scorers").value = namesFromIds(m.scorers);
  matchOutcomeManual = !teamGoals(m).ok;
  openMatchEditor("Editar partido");
  $("carga-more").open = Boolean(m.comment || m.newsText || m.goalOfMatch);
};

window.deleteMatch = (id) => {
  if (!requireAdmin()) return;
  if (!confirm("Eliminar este partido?")) return;
  state.matches = state.matches.filter((m) => m.id !== id);
  renderAll();
};

// ===== Navegación: 6 secciones, algunas con subsecciones =====
const viewGroups = {
  inicio: ["dashboard"],
  plantel: ["players", "especiales", "votacion"],
  fechas: ["matches", "mvp", "calendar", "awards"],
  numeros: ["tabla", "rankings", "pairs", "rivalries", "leyendas"],
  sorteo: ["draw", "draft"],
  fotos: ["gallery"]
};
const panelLabels = {
  players: "Plantel", especiales: "Cartas especiales", votacion: "Votación de medias",
  matches: "Partidos", mvp: "MVP", draw: "Sorteo", draft: "Draft", calendar: "Calendario", awards: "Figuras",
  tabla: "Tabla", rankings: "Rankings", pairs: "Duplas", rivalries: "Rivalidades", leyendas: "Salón de la fama"
};
const lastPanelInGroup = {};

function groupOfPanel(panelId) {
  return Object.keys(viewGroups).find((group) => viewGroups[group].includes(panelId)) || "inicio";
}

function showPanel(panelId, { updateHash = true, scroll = true } = {}) {
  if (viewGroups[panelId]) panelId = lastPanelInGroup[panelId] || viewGroups[panelId][0];
  if (!$(panelId)) panelId = "dashboard";
  const group = groupOfPanel(panelId);
  lastPanelInGroup[group] = panelId;
  document.body.dataset.view = group;
  document.querySelectorAll("button[data-view]").forEach((b) => {
    const active = b.dataset.view === group;
    b.classList.toggle("active", active);
    if (active) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === panelId));
  const subnav = $("subnav");
  const panels = viewGroups[group];
  if (panels.length > 1) {
    subnav.hidden = false;
    subnav.innerHTML = panels.map((id) => `<button class="subnav-item${id === panelId ? " active" : ""}" type="button" data-tab="${id}"${id === panelId ? ' aria-current="true"' : ""}>${panelLabels[id]}</button>`).join("");
  } else {
    subnav.hidden = true;
    subnav.innerHTML = "";
  }
  if (updateHash) history.replaceState(null, "", panelId === "dashboard" ? location.pathname + location.search : `#${panelId}`);
  if (scroll) window.scrollTo({ top: 0 });
}

document.addEventListener("click", (event) => {
  const viewButton = event.target.closest("button[data-view]");
  if (viewButton) { showPanel(viewButton.dataset.view); return; }
  const viewLink = event.target.closest("[data-view-link]");
  if (viewLink) { event.preventDefault(); showPanel(viewLink.dataset.viewLink); return; }
  const tabButton = event.target.closest("[data-tab], [data-tab-jump]");
  if (tabButton) showPanel(tabButton.dataset.tab || tabButton.dataset.tabJump);
});

document.addEventListener("click", (event) => {
  const jump = event.target.closest("[data-season-jump]");
  if (!jump) return;
  const [panel, year] = jump.dataset.seasonJump.split(":");
  if (panel === "tabla") selectedTablaYear = year;
  if (panel === "rankings") selectedRankingYear = year;
  if (panel === "awards") selectedAwardsSeason = year;
  if (panel === "pairs") selectedPairsSeason = year;
  if (panel === "rivalries") selectedRivalrySeason = year;
  renderAll();
  showPanel(panel);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const target = event.target.closest("[role='button'][data-open-player], [role='button'][data-open-match]");
  if (!target || target !== event.target) return;
  event.preventDefault();
  target.click();
});

$("calendar-grid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-calendar-date]");
  if (!button) return;
  selectedCalendarDate = button.dataset.calendarDate;
  const matches = state.matches.filter((match) => match.date === selectedCalendarDate);
  renderCalendar();
  if (matches.length) openMatchModal(matches[0]);
});

$("pairs-grid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-pair-key]");
  if (!button) return;
  openPairModal(button.dataset.pairKey);
});

$("player-cards").addEventListener("click", (event) => {
  const editButton = event.target.closest("[data-edit-player]");
  if (editButton) {
    event.preventDefault();
    event.stopPropagation();
    window.editPlayer(editButton.dataset.editPlayer);
    return;
  }
  const deleteButton = event.target.closest("[data-delete-player]");
  if (deleteButton) {
    event.preventDefault();
    event.stopPropagation();
    window.deletePlayer(deleteButton.dataset.deletePlayer);
    return;
  }
  if (event.target.closest("button")) return;
  const card = event.target.closest("[data-open-player]");
  if (!card) return;
  openPlayerModal(card.dataset.openPlayer);
});

$("close-match-modal").addEventListener("click", closeMatchModal);
$("match-modal").addEventListener("click", (event) => {
  if (event.target.id === "match-modal") closeMatchModal();
  const galleryButton = event.target.closest("[data-open-player-gallery]");
  if (galleryButton) openPlayerGallery(galleryButton.dataset.openPlayerGallery);
  const backButton = event.target.closest("[data-back-player]");
  if (backButton) openPlayerModal(backButton.dataset.backPlayer);
  const uploadButton = event.target.closest("[data-upload-player-gallery]");
  if (uploadButton) uploadPlayerGallery(uploadButton.dataset.uploadPlayerGallery);
  const editPlayerButton = event.target.closest("[data-edit-player-modal]");
  if (editPlayerButton) {
    closeMatchModal();
    window.editPlayer(editPlayerButton.dataset.editPlayerModal);
    return;
  }
  const stepButton = event.target.closest("[data-gallery-step]");
  if (stepButton) {
    const profile = event.target.closest("[data-player-profile]");
    if (profile) stepPlayerGallery(profile.dataset.playerProfile, Number(stepButton.dataset.galleryStep));
  }
});
$("match-modal").addEventListener("change", (event) => {
  if (event.target.id !== "profile-pair-season") return;
  selectedPlayerPairSeason = event.target.value;
  const profile = event.target.closest("[data-player-profile]");
  if (profile) openPlayerModal(profile.dataset.playerProfile);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !$("image-lightbox").classList.contains("hidden")) {
    closeImageLightbox();
    return;
  }
  if (event.key === "Escape") closeMatchModal();
});

$("prev-year").addEventListener("click", () => {
  calendarYear -= 1;
  selectedCalendarDate = null;
  renderCalendar();
});

$("next-year").addEventListener("click", () => {
  calendarYear += 1;
  selectedCalendarDate = null;
  renderCalendar();
});

$("new-player").addEventListener("click", () => {
  if (!requireAdmin()) return;
  $("player-form").reset();
  $("player-id").value = "";
  $("positionPrimary").value = "field";
  $("positionSecondary").value = "";
  $("cardStyle").value = "normal";
  $("applySuggestedRating").checked = false;
  $("playerGallery").value = "";
  updatePositionRatingSummary();
  revealPlayerForm();
});
$("cancel-player").addEventListener("click", () => $("player-form").classList.add("hidden"));
["positionPrimary", "positionSecondary", "pace", "shooting", "passing", "dribbling", "defense", "physical"].forEach((id) => {
  $(id).addEventListener("input", updatePositionRatingSummary);
  $(id).addEventListener("change", updatePositionRatingSummary);
});
$("apply-suggested-rating").addEventListener("click", applySuggestedRatingToForm);
$("player-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!requireAdmin()) return;
  const id = $("player-id").value || uid("player");
  const previous = byId(id) || {};
  if ($("applySuggestedRating").checked) applySuggestedRatingToForm();
  const isKeeper = goalkeeperIds.includes(id) || $("positionPrimary").value === "goalkeeper";
  const primary = isKeeper ? "goalkeeper" : $("positionPrimary").value;
  const secondary = isKeeper ? "" : $("positionSecondary").value;
  const player = {
    ...previous,
    id,
    nickname: $("nickname").value.trim(),
    position: isKeeper ? "Arquero" : "Jugador de campo",
    role: isKeeper ? "goalkeeper" : "field",
    positionPrimary: primary,
    positionSecondary: secondary,
    foot: $("foot").value,
    photo: $("photo").value.trim(),
    aliases: $("playerAliases").value.split("\n").map((s) => s.trim()).filter(Boolean),
    gallery: normalizeGalleryList($("playerGallery").value),
    cardStyle: $("cardStyle").value,
    overall: Number($("overall").value),
    pace: Number($("pace").value),
    shooting: Number($("shooting").value),
    passing: Number($("passing").value),
    dribbling: Number($("dribbling").value),
    defense: Number($("defense").value),
    physical: Number($("physical").value)
  };
  const index = state.players.findIndex((p) => p.id === id);
  if (index >= 0) state.players[index] = player;
  else state.players.push(player);
  $("player-form").classList.add("hidden");
  renderAll();
  saveToCloud({ quiet: true });
});

function openMatchEditor(title) {
  partido.loadingId = null;
  $("match-editor-title").textContent = title;
  matchFormError("");
  $("match-saved-message").textContent = "";
  $("paste-list-box").classList.add("hidden");
  renderMatchForm();
  $("match-form").classList.remove("hidden");
  $("match-form").scrollIntoView({behavior:"smooth",block:"start"});
}
$("quick-match").addEventListener("click",()=>{ showPanel("matches"); $("new-match").click(); });
$("new-match").addEventListener("click", () => {
  if (!requireAdmin()) return;
  $("match-form").reset();
  $("match-id").value = "";
  $("match-date").value = lastSunday();
  $("venue").value = "Brown";
  $("goal-of-match").value = "";
  setMulti("team-a", []);
  setMulti("team-b", []);
  $("scorers").value = "";
  $("match-outcome").value = "";
  matchOutcomeManual = false;
  $("carga-more").open = false;
  openMatchEditor("Nuevo partido");
});
$("cancel-match").addEventListener("click", () => $("match-form").classList.add("hidden"));
$("match-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!requireAdmin()) return;
  const saveButton = $("save-match");
  if (saveButton.disabled) return;
  if (!$("match-date").value) { matchFormError("Falta la fecha del partido."); return; }
  if (!$("match-id").value && (!readMulti("team-a").length || !readMulti("team-b").length)) {
    matchFormError("Falta armar los equipos: sumá al menos un jugador a cada uno.");
    return;
  }
  if (!$("match-outcome").value) { matchFormError("Falta el resultado: cargá los goles o tocá quién ganó."); return; }
  const sameDay = state.matches.find((m) => m.date === $("match-date").value && m.id !== $("match-id").value);
  if (!$("match-id").value && sameDay && !confirm(`Ya hay un partido cargado el ${formatDate(sameDay.date, true)}. ¿Guardar otro ese mismo día?`)) return;
  const id = $("match-id").value || uid("match");
  const score = outcomeToScore($("match-outcome").value);
  const match = {
    id,
    date: $("match-date").value,
    venue: $("venue").value.trim(),
    teamA: readMulti("team-a"),
    teamB: readMulti("team-b"),
    scoreA: score.scoreA,
    scoreB: score.scoreB,
    scorers: parsePlayerList($("scorers").value),
    assisters: state.matches.find(m=>m.id===id)?.assisters || [],
    mvp: $("mvp").value,
    goalOfMatch: $("goal-of-match").value,
    newsText: $("newsText").value.trim(),
    comment: $("comment").value.trim()
  };
  const previous = state.matches;
  state.matches = state.matches.filter((m) => m.id !== id).concat(match);
  saveButton.disabled = true;
  matchFormError("");
  saveButton.textContent = "Guardando…";
  let ok = false;
  try { ok = await saveToCloud({quiet:true}); } catch (e) { console.error(e); }
  saveButton.disabled = false;
  saveButton.textContent = "Guardar partido";
  if (!ok) {
    state.matches = previous;
    matchFormError("No se pudo guardar. No se perdió nada: probá de nuevo.");
    return;
  }
  $("match-form").classList.add("hidden");
  renderAll();
  $("match-saved-message").textContent = "Partido guardado. Ya se actualizaron la tabla, los rankings y el calendario.";
  if (typeof motmAutoOpen === "function") motmAutoOpen(match);
  partidoPlayed();
  $("match-saved-message").scrollIntoView({behavior:"smooth",block:"center"});
});

$("match-form").addEventListener("click", (event) => {
  const b = event.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.cargaTeam !== undefined) setPlayerTeam(d.cargaId, d.cargaTeam);
  else if (d.goalStep) {
    const counts = scorerCountMap();
    counts[d.goalId] = Math.max(0, (counts[d.goalId] || 0) + Number(d.goalStep));
    matchOutcomeManual = false; // los goles mandan hasta que se toque el resultado
    writeScorersFromCounts(counts);
    renderMatchForm();
    $("match-form").querySelector(`[data-goal-id="${d.goalId}"][data-goal-step="${d.goalStep}"]`)?.focus();
  } else if (d.cargaResult) {
    matchOutcomeManual = true;
    $("match-outcome").value = d.cargaResult;
    renderMatchForm();
  } else if (d.cargaSource === "draft") {
    partidoFill(partido.rows.find((r) => r.id === d.draftId));
  } else if (d.cargaSource === "sorteo") setMatchTeams(pendingDraw.teamA, pendingDraw.teamB);
  else if (d.cargaSource === "lista") $("paste-list-box").classList.toggle("hidden");
});

$("match-list").addEventListener("click", (event) => {
  const card = event.target.closest("[data-open-match]");
  if (!card) return;
  const match = state.matches.find((item) => item.id === card.dataset.openMatch);
  if (match) openMatchModal(match);
});

$("generate-teams").addEventListener("click", generateTeams);
$("confirmed-list").addEventListener("change", (event) => {
  if (event.target.matches("input[type='checkbox']")) enforceDrawLimit(event.target);
});

$("draw-paste-toggle").addEventListener("click", () => {
  $("draw-paste-box").classList.toggle("hidden");
});

$("draw-paste-clear").addEventListener("click", () => {
  document.querySelectorAll("#confirmed-list input:checked").forEach((cb) => { cb.checked = false; });
  updateDrawCounter();
});

$("draw-paste-apply").addEventListener("click", () => {
  const text = $("draw-paste-input").value;
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const unresolved = [];
  const toCheck = [];

  lines.forEach((line) => {
    const result = fuzzyFindPlayer(line);
    if (result && !result.ambiguous) {
      toCheck.push(result.player.id);
    } else if (result && result.ambiguous) {
      unresolved.push({ name: line, candidates: result.candidates });
    } else {
      unresolved.push({ name: line, candidates: [] });
    }
  });

  document.querySelectorAll("#confirmed-list input:checked").forEach((cb) => { cb.checked = false; });
  toCheck.forEach((id) => {
    const cb = document.querySelector(`#confirmed-list input[value="${id}"]`);
    if (cb) cb.checked = true;
  });
  updateDrawCounter();

  if (unresolved.length) {
    const names = unresolved.map((u) => `"${u.name}"`).join(", ");
    alert(`No se reconocieron: ${names}`);
  }

  $("draw-paste-box").classList.add("hidden");
  $("draw-paste-input").value = "";
});
$("ranking-year").addEventListener("change", (event) => {
  selectedRankingYear = event.target.value;
  renderRankings();
});
$("pairs-season").addEventListener("change", (event) => {
  selectedPairsSeason = event.target.value;
  renderPairs();
});
$("rivalry-season").addEventListener("change", (event) => {
  selectedRivalrySeason = event.target.value;
  renderRivalries();
});
$("awards-season").addEventListener("change", (event) => {
  selectedAwardsSeason = event.target.value;
  renderAwards();
});
$("reshuffle-draw").addEventListener("click", () => {
  if (!requireAdmin()) return;
  reshuffleTeams();
});
$("save-draw").addEventListener("click", () => {
  if (!requireAdmin()) return;
  if (!pendingDraw) return;
  showPanel("matches");
  $("new-match").click();
  setMatchTeams(pendingDraw.teamA, pendingDraw.teamB);
});

$("restore-roster").addEventListener("click", () => {
  if (!requireAdmin()) return;
  restoreRoster();
});
$("export-data").addEventListener("click", () => {
  if (!requireAdmin()) return;
  exportData();
});
$("import-data").addEventListener("click", () => {
  if (!requireAdmin()) return;
  $("import-file").click();
});
$("import-file").addEventListener("change", (event) => {
  if (!requireAdmin()) return;
  const file = event.target.files?.[0];
  if (!file) return;
  importData(file);
  event.target.value = "";
});
$("cloud-load").addEventListener("click", () => {
  if (!requireAdmin()) return;
  loadFromCloud();
});
$("cloud-save").addEventListener("click", saveToCloud);
// ===== PASTE LIST FEATURE =====

function normalizeForMatch(str) {
  return str.toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .trim();
}

function fuzzyFindPlayer(name) {
  const norm = normalizeForMatch(name);
  if (!norm) return null;
  const guest = guestPlayers.find((p) => normalizeForMatch(p.nickname) === norm);
  if (guest) return { player: guest, ambiguous: false };
  const words = norm.split(/\s+/);
  const matches = state.players.filter((p) => {
    const nickNorm = normalizeForMatch(p.nickname);
    if (nickNorm === norm) return true;
    const aliases = (p.aliases || []).map(normalizeForMatch);
    if (aliases.includes(norm)) return true;
    const allTerms = [nickNorm, ...aliases];
    const searchWords = norm.split(/\s+/);
    return allTerms.some((term) => {
      const termWords = term.split(/\s+/);
      return searchWords.some((sw) =>
        termWords.some((nw) => nw === sw || (sw.length >= 3 && nw.length >= 3 && (nw.startsWith(sw) || sw.startsWith(nw))))
      );
    });
  });
  if (matches.length === 1) return { player: matches[0], ambiguous: false };
  if (matches.length > 1) {
    // Gana el que coincide en más palabras: "Lucas Duarte" es Duarte, no Romero Lucas.
    const score = (p) => {
      const nick = normalizeForMatch(p.nickname);
      if (nick === norm) return 100;
      const terms = [nick, ...(p.aliases || []).map(normalizeForMatch)].join(" ").split(/\s+/);
      return words.reduce((n, w) => n + (terms.includes(w) ? 3 : terms.some((t) => t.length >= 3 && w.length >= 3 && (t.startsWith(w) || w.startsWith(t))) ? 1 : 0), 0);
    };
    const ranked = matches.map((p) => ({ p, n: score(p) })).sort((a, b) => b.n - a.n);
    const best = ranked.filter((r) => r.n === ranked[0].n).map((r) => r.p);
    if (best.length === 1) return { player: best[0], ambiguous: false };
    return { player: best[0], ambiguous: true, candidates: best };
  }
  return null;
}

function parsePasteList(text) {
  const lines = text.split(/\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  let currentTeam = null;
  const teams = { A: [], B: [] };
  for (const line of lines) {
    const norm = normalizeForMatch(line);
    if (norm.includes("blanco") || norm.includes("white") || norm === "a") {
      currentTeam = "A";
    } else if (norm.includes("negro") || norm.includes("black") || norm === "b") {
      currentTeam = "B";
    } else if (currentTeam) {
      teams[currentTeam].push(line);
    }
  }
  return teams;
}

function applyResolvedPlayers(resolved) {
  resolved.forEach(({ playerId, team }) => {
    if (playerId) setPlayerTeam(playerId, team === "A" ? "white" : "black");
  });
}

let pasteResolverCallback = null;

function openPasteResolver(unresolvedItems) {
  const rows = document.getElementById("paste-resolver-rows");
  rows.innerHTML = unresolvedItems.map((item, i) => `
    <div class="paste-resolve-row">
      <span class="paste-resolve-name">"${item.name}"</span>
      <span class="paste-resolve-team ${item.team === "A" ? "white" : "black"}">${item.team === "A" ? "Blanco" : "Negro"}</span>
      <select class="paste-resolve-select" data-resolve-index="${i}" data-resolve-team="${item.team}">
        <option value="">Ningún jugador</option>
        ${guestPlayers.map((p) => `<option value="${p.id}">${p.nickname}</option>`).join("")}
        ${state.players.map((p) => {
          const pre = item.candidates && item.candidates.some((c) => c.id === p.id) ? "(parecido) " : "";
          return `<option value="${p.id}"${item.candidates && item.candidates[0]?.id === p.id ? " selected" : ""}>${pre}${p.nickname}</option>`;
        }).join("")}
      </select>
    </div>
  `).join("");
  document.getElementById("paste-resolver-modal").classList.remove("hidden");
}

function closePasteResolver() {
  document.getElementById("paste-resolver-modal").classList.add("hidden");
  pasteResolverCallback = null;
}

function processPastedList() {
  const text = document.getElementById("paste-list-input").value;
  if (!text.trim()) return;
  const { A: namesA, B: namesB } = parsePasteList(text);
  if (!namesA.length && !namesB.length) {
    alert('No se encontraron equipos. Asegurate de incluir "Equipo blanco" y "Equipo negro" como encabezados.');
    return;
  }
  const resolved = [];
  const unresolved = [];
  const processTeam = (names, team) => {
    names.forEach((name) => {
      const result = fuzzyFindPlayer(name);
      if (result && !result.ambiguous) {
        resolved.push({ playerId: result.player.id, team });
      } else if (result && result.ambiguous) {
        unresolved.push({ name, team, candidates: result.candidates });
      } else {
        unresolved.push({ name, team, candidates: [] });
      }
    });
  };
  processTeam(namesA, "A");
  processTeam(namesB, "B");

  // First apply clearly resolved players
  applyResolvedPlayers(resolved);

  if (unresolved.length > 0) {
    openPasteResolver(unresolved);
  }
}

function bindIfExists(id, event, handler) {
  const el = document.getElementById(id);
  if (el) el.addEventListener(event, handler);
}

bindIfExists("paste-list-apply", "click", processPastedList);
bindIfExists("paste-list-clear", "click", () => {
  state.players.forEach((p) => setPlayerTeam(p.id, ""));
  const input = document.getElementById("paste-list-input");
  if (input) input.value = "";
});
bindIfExists("paste-resolver-apply", "click", () => {
  const selects = document.querySelectorAll(".paste-resolve-select");
  selects.forEach((sel) => {
    const team = sel.dataset.resolveTeam;
    const playerId = sel.value;
    if (playerId) applyResolvedPlayers([{ playerId, team }]);
  });
  closePasteResolver();
});
bindIfExists("paste-resolver-close", "click", closePasteResolver);
bindIfExists("paste-resolver-skip", "click", closePasteResolver);
bindIfExists("paste-resolver-modal", "click", (e) => {
  if (e.target.id === "paste-resolver-modal") closePasteResolver();
});
$("player-gallery-file").addEventListener("change", async (event) => {
  await addPlayerGalleryFiles(event.target.files);
  event.target.value = "";
});

// News photo upload
let pendingNewsPhotoMatchId = "";
document.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-upload-news-photo]");
  if (!btn || !isAdmin()) return;
  pendingNewsPhotoMatchId = btn.dataset.uploadNewsPhoto;
  $("news-photo-file")?.click();
});
bindIfExists("news-photo-file", "change", async (event) => {
  const file = event.target.files[0];
  if (!file || !pendingNewsPhotoMatchId) return;
  try {
    const base64 = await compressImage(file);
    const match = state.matches.find(m => m.id === pendingNewsPhotoMatchId);
    if (match) { match.newsPhoto = base64; saveState(); renderDashboard(); }
  } catch(e) { console.error("Error subiendo foto de noticia:", e); }
  event.target.value = "";
});

// Scorer photo upload
let pendingScorerPhotoId = "";
document.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-upload-scorer-photo]");
  if (!btn || !isAdmin()) return;
  pendingScorerPhotoId = btn.dataset.uploadScorerPhoto;
  $("scorer-photo-file")?.click();
});
bindIfExists("scorer-photo-file", "change", async (event) => {
  const file = event.target.files[0];
  if (!file || !pendingScorerPhotoId) return;
  try {
    const base64 = await compressImage(file);
    const player = byId(pendingScorerPhotoId);
    if (player) { player.featurePhoto = base64; saveState(); renderTopScorer(); }
  } catch(e) { console.error("Error subiendo foto del goleador:", e); }
  event.target.value = "";
});

// Gallery upload
bindIfExists("gallery-upload-btn", "click", () => {
  if (!requireAdmin()) return;
  $("gallery-upload-file")?.click();
});
bindIfExists("gallery-upload-file", "change", async (event) => {
  const files = event.target.files;
  if (!files?.length) return;
  const images = await readGalleryFiles(files);
  if (!state.galleryUploads) state.galleryUploads = [];
  state.galleryUploads.unshift(...images);
  saveState();
  renderGallery();
  event.target.value = "";
});
document.addEventListener("click", (event) => {
  const image = event.target.closest("[data-lightbox-src]");
  if (!image) return;
  openImageLightbox(image.dataset.lightboxSrc, image.alt || "Imagen ampliada");
});
$("image-lightbox-close").addEventListener("click", closeImageLightbox);
$("image-lightbox").addEventListener("click", (event) => {
  if (event.target.id === "image-lightbox") closeImageLightbox();
});
// Dark mode
function applyTheme(theme) {
  document.body.dataset.theme = theme;
  const toggle = document.getElementById("theme-toggle");
  toggle.setAttribute("aria-label", theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#121412" : "#f1f2ee");
}
applyTheme(localStorage.getItem("mb-theme") === "dark" ? "dark" : "light");
document.getElementById("theme-toggle").addEventListener("click", () => {
  const next = document.body.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  localStorage.setItem("mb-theme", next);
});

// Tabla year selector
document.addEventListener("change", (event) => {
  if (event.target.id === "tabla-year") {
    selectedTablaYear = event.target.value;
    renderTabla();
  }
});

$("login-open").addEventListener("click", () => $("login-modal").classList.remove("hidden"));
$("login-close").addEventListener("click", closeLoginModal);
$("login-modal").addEventListener("click", (event) => {
  if (event.target.id === "login-modal") closeLoginModal();
});
$("login-form").addEventListener("submit", (event) => {
  event.preventDefault();
  loginAdmin($("login-email").value.trim(), $("login-password").value);
});
$("logout-button").addEventListener("click", logoutAdmin);

renderAll();
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
showPanel(location.hash.slice(1) || "dashboard", { updateHash: false });
window.addEventListener("load", () => window.scrollTo({ top: 0 }));
window.addEventListener("hashchange", () => showPanel(location.hash.slice(1) || "dashboard", { updateHash: false }));
setupSupabase();
loadFromCloud({ quiet: true });

function closeLoginModal() {
  $("login-modal").classList.add("hidden");
}
