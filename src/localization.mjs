import {config} from "./configuration.mjs";
import {parentHost} from "./compatibility.mjs";
// UI follows the Home Assistant language (or browser language).
const TEXT={
 de:{debug:{native:"Nativ",original:"Original",pack:"Paket",boxes:"Boxen",replacement:"Ersatz",hide:"Ausgeblendet",
  mode:"Modus",scope:"Etage/Raum",camera:"Kamera",inspection:"Auswahl",structure:"Bauwerk",override:"Vorgabe",missing:"Kein sicherer Ersatz",pending:"Ersatz ausstehend",empty:"Keine Objekte"},
  labels:["Grundriss","Möbel","Details","Full"],display:"Darstellung",
  hint:"Grundriss / Möbel-LOD / Zubehör-LOD / Originalmodelle",progress:"3D-Modelle laden",models:"3D-Modelle",
  loaded:"Geladene 3D-Modelle",unavailable:"nicht verfügbar",delayed:"noch offen",fallback:"LOD deaktiviert – native Ansicht aktiv"},
 en:{debug:{native:"Native",original:"Original",pack:"Pack",boxes:"Boxes",replacement:"Replacement",hide:"Hidden",
  mode:"Mode",scope:"Floor/room",camera:"Camera",inspection:"Selection",structure:"Structure",override:"Override",missing:"No safe fallback",pending:"Replacement pending",empty:"No objects"},
  labels:["Floor plan","Furniture","Details","Full"],display:"Display",
  hint:"Floor plan / furniture LOD / accessory LOD / original models",progress:"Loading 3D models",models:"3D models",
  loaded:"Loaded 3D models",unavailable:"unavailable",delayed:"still pending",fallback:"LOD disabled – native view active"}
};
export function languageFor(component=null){
 const configured=config?.language;
 if(configured==="de"||configured==="en")return configured;
 const locale=component?.hass?.language??parentHost(component)?.hass?.language??globalThis.navigator?.language??"en";
 return String(locale).toLowerCase().startsWith("de")?"de":"en";
}
export const texts=component=>TEXT[languageFor(component)];

// Multilingual object vocabulary, including built-in pack identifiers.
// Classify the item's own identifier first; display names are fallbacks.
// Ambiguous terms such as "table lamp" or "TV cabinet" are resolved by
// specific compound terms before generic tokens.
export const STRUCTURAL=/^(?:stairs|stairwell|staircase|treppe|treppenhaus|stiege|column|pillar|pilaster|beam|beams|chimney|balustrade|railing|brustung|stuetze|stutze)(?:_|$)/;
export const STRUCTURAL_EXACT=/^(?:landing|steps_outdoor|platform|half_wall|glass_wall|sliding_wall|gallery_rail_glass|rail_(?:metal|glass|wood|corner)|divider_slats|fireplace_builtin)$/;
export const FIXTURE=/(?:^|_)(?:kitchen_unit|kitchen_cabinet|kitchen_island|kitchen_wall|kitchen_tall|outdoor_kitchen|kucheninsel|kuchenschrank|arbeitsplatte|worktop|countertop|washbasin|wash_basin|pedestal_basin|vanity|waschtisch|lavabo|lavatory|bathtub|bath_tub|badewanne|shower|dusche|toilet|toilette|wc|urinal|bidet|utility_sink|spule|sink|hob|kochfeld|dishwasher|geschirrspuler|fridge|kuhlschrank|oven|backofen|cooker)(?:_|$)/;
export const FURNITURE=/(?:^|_)(?:sofa|couch|sectional|loveseat|armchair|sessel|stuhl|chairs?|bench|bank|pouf|stools?|hocker|table|tisch|desk|schreibtisch|pult|wardrobe|schrank|cabinet|sideboard|kommode|dresser|shelf|shelves|regal|bookcase|bookshelf|bed|bett|bunk|nightstand|nachttisch|lowboard|highboard|lounger|liege|hammock|hangematte|hangesessel|bean_bag|chaise_longue|recliner|wingback|boxspring|crib|cot|cat_tree|kratzbaum|workbench|werkbank|teppich|rug|coat_rack|coat_stand|clothes_rail|vitrine|vitrines|lounge_set|cinema_seat|cinema_row|locker|bar_cart|kitchen_trolley)(?:_|$)/;
export const GERMAN_FURNITURE=/(?:^|_)(?:ecksofa|wohnlandschaft|esstisch|beistelltisch|couchtisch|gartentisch|bartisch|burostuhl|buerostuhl|esszimmerstuhl|gartenstuhl|kleiderschrank|bucherregal|buecherregal|schuhregal|hochschrank|unterschrank|hangesessel|haengesessel|doppelbett|einzelbett|nachtkastchen|tv_mobel|fernsehmobel|garderobe|gartenbank)(?:_|$)/;
export const ACCESSORY=/(?:^|_)(?:lamp|light|leuchte|lampe|licht|monitor|screen|display|television|tv|speaker|subwoofer|lautsprecher|soundbar|router|camera|kamera|printer|drucker|coffee_machine|kaffeemaschine|kaffeevollautomat|toaster|kettle|mixer|towel_rail|handtuchhalter|thermostat|clock|uhr|watch|washer|dryer|waschmaschine|tumbler|toy|spielzeug|plant|pflanze|sensor|detector|inverter|battery|mower|roboter|vacuum|keyboard|mouse|maus|tastatur|laptop|notebook|projector|server|network|nas|meter|fuse|welder|compressor|drill|arcade|console)(?:_|$)/;
export const FURNITURE_COMPOUND=/(?:^|_)(?:tv_board|tv_moebel|tv_mobel|tv_cabinet|media_wall|media_rack|fernsehmobel|desk_standing|gaming_desk|tool_cabinet|filing_cabinet|workbench|console_table|heavy_shelf|shelf_rack|steel_shelf|record_shelf|toy_shelf|bed_ambient|wardrobe_light|vanity_table|dressing_table_light|display_cabinet|wall_unit_vitrines|wall_unit_tv|shelf_led|garden_table|plant_stool|plant_shelf)(?:_|$)/;
export const FIXTURE_COMPOUND=/(?:^|_)(?:mirror_cabinet|spiegelschrank|double_vanity|utility_sink|shower_rain_led)(?:_|$)/;
export const ACCESSORY_COMPOUND=/(?:^|_)(?:table_saw|frame_table|picture_frame|projector_table|toy_boxes|toy_box|watch_box|raised_bed|garden_shower|pet_stairs|cat_steps|thermo_cooker|pizza_oven|wine_fridge|chest_freezer|meter_cabinet|server_rack|network_rack|meter_box|tv_on_stand|smart_display|screen_wall|play_kitchen)(?:_|$)/;
export const BUILTIN_KITCHEN_PACK=/^pack:nextfloor\.(?:a_)?kueche2?:/;
