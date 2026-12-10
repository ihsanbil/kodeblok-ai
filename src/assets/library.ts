/* Library pictures from Kenney packs (CC0, https://kenney.nl), made by tools/import-kenney.py.
   The files are in public/library/; the license is public/library/LICENSE-Kenney.txt. Do not edit by hand. */
export interface LibSprite { id: string; name: string; genre: string; more?: string[]; extra?: boolean; n?: number }
export interface LibBackdrop { id: string; name: string; genre: string }
export const LIB_SPRITES: readonly LibSprite[] = [
 {
  "id": "k_bear",
  "name": "Bear",
  "genre": "Animals"
 },
 {
  "id": "k_buffalo",
  "name": "Buffalo",
  "genre": "Animals"
 },
 {
  "id": "k_chick",
  "name": "Baby chick",
  "genre": "Animals"
 },
 {
  "id": "k_chicken",
  "name": "Chicken",
  "genre": "Animals"
 },
 {
  "id": "k_cow",
  "name": "Cow",
  "genre": "Animals"
 },
 {
  "id": "k_crocodile",
  "name": "Crocodile",
  "genre": "Animals"
 },
 {
  "id": "k_dog",
  "name": "Dog",
  "genre": "Animals"
 },
 {
  "id": "k_duck",
  "name": "Green duck",
  "genre": "Animals"
 },
 {
  "id": "k_elephant",
  "name": "Elephant",
  "genre": "Animals"
 },
 {
  "id": "k_frog",
  "name": "Frog",
  "genre": "Animals"
 },
 {
  "id": "k_giraffe",
  "name": "Giraffe",
  "genre": "Animals"
 },
 {
  "id": "k_goat",
  "name": "Goat",
  "genre": "Animals"
 },
 {
  "id": "k_gorilla",
  "name": "Gorilla",
  "genre": "Animals"
 },
 {
  "id": "k_hippo",
  "name": "Hippo",
  "genre": "Animals"
 },
 {
  "id": "k_horse",
  "name": "Horse",
  "genre": "Animals"
 },
 {
  "id": "k_monkey",
  "name": "Monkey",
  "genre": "Animals"
 },
 {
  "id": "k_moose",
  "name": "Moose",
  "genre": "Animals"
 },
 {
  "id": "k_narwhal",
  "name": "Narwhal",
  "genre": "Animals"
 },
 {
  "id": "k_owl",
  "name": "Owl",
  "genre": "Animals"
 },
 {
  "id": "k_panda",
  "name": "Big panda",
  "genre": "Animals"
 },
 {
  "id": "k_parrot",
  "name": "Parrot",
  "genre": "Animals"
 },
 {
  "id": "k_penguin",
  "name": "Blue penguin",
  "genre": "Animals"
 },
 {
  "id": "k_pig",
  "name": "Pig",
  "genre": "Animals"
 },
 {
  "id": "k_rabbit",
  "name": "Grey rabbit",
  "genre": "Animals"
 },
 {
  "id": "k_rhino",
  "name": "Rhino",
  "genre": "Animals"
 },
 {
  "id": "k_sloth",
  "name": "Sloth",
  "genre": "Animals"
 },
 {
  "id": "k_snake",
  "name": "Snake",
  "genre": "Animals"
 },
 {
  "id": "k_walrus",
  "name": "Walrus",
  "genre": "Animals"
 },
 {
  "id": "k_whale",
  "name": "Whale",
  "genre": "Animals"
 },
 {
  "id": "k_zebra",
  "name": "Zebra",
  "genre": "Animals"
 },
 {
  "id": "k_femaleAdventurer_idle",
  "name": "Adventurer girl",
  "genre": "People",
  "more": [
   "k_femaleAdventurer_walk0",
   "k_femaleAdventurer_walk1",
   "k_femaleAdventurer_walk2",
   "k_femaleAdventurer_walk3",
   "k_femaleAdventurer_jump",
   "k_femaleAdventurer_cheer0",
   "k_femaleAdventurer_cheer1"
  ]
 },
 {
  "id": "k_femaleAdventurer_walk0",
  "name": "Adventurer girl",
  "genre": "People",
  "extra": true,
  "n": 2
 },
 {
  "id": "k_femaleAdventurer_walk1",
  "name": "Adventurer girl",
  "genre": "People",
  "extra": true,
  "n": 3
 },
 {
  "id": "k_femaleAdventurer_walk2",
  "name": "Adventurer girl",
  "genre": "People",
  "extra": true,
  "n": 4
 },
 {
  "id": "k_femaleAdventurer_walk3",
  "name": "Adventurer girl",
  "genre": "People",
  "extra": true,
  "n": 5
 },
 {
  "id": "k_femaleAdventurer_jump",
  "name": "Adventurer girl",
  "genre": "People",
  "extra": true,
  "n": 6
 },
 {
  "id": "k_femaleAdventurer_cheer0",
  "name": "Adventurer girl",
  "genre": "People",
  "extra": true,
  "n": 7
 },
 {
  "id": "k_femaleAdventurer_cheer1",
  "name": "Adventurer girl",
  "genre": "People",
  "extra": true,
  "n": 8
 },
 {
  "id": "k_maleAdventurer_idle",
  "name": "Adventurer boy",
  "genre": "People",
  "more": [
   "k_maleAdventurer_walk0",
   "k_maleAdventurer_walk1",
   "k_maleAdventurer_walk2",
   "k_maleAdventurer_walk3",
   "k_maleAdventurer_jump",
   "k_maleAdventurer_cheer0",
   "k_maleAdventurer_cheer1"
  ]
 },
 {
  "id": "k_maleAdventurer_walk0",
  "name": "Adventurer boy",
  "genre": "People",
  "extra": true,
  "n": 2
 },
 {
  "id": "k_maleAdventurer_walk1",
  "name": "Adventurer boy",
  "genre": "People",
  "extra": true,
  "n": 3
 },
 {
  "id": "k_maleAdventurer_walk2",
  "name": "Adventurer boy",
  "genre": "People",
  "extra": true,
  "n": 4
 },
 {
  "id": "k_maleAdventurer_walk3",
  "name": "Adventurer boy",
  "genre": "People",
  "extra": true,
  "n": 5
 },
 {
  "id": "k_maleAdventurer_jump",
  "name": "Adventurer boy",
  "genre": "People",
  "extra": true,
  "n": 6
 },
 {
  "id": "k_maleAdventurer_cheer0",
  "name": "Adventurer boy",
  "genre": "People",
  "extra": true,
  "n": 7
 },
 {
  "id": "k_maleAdventurer_cheer1",
  "name": "Adventurer boy",
  "genre": "People",
  "extra": true,
  "n": 8
 },
 {
  "id": "k_femalePerson_idle",
  "name": "Girl",
  "genre": "People",
  "more": [
   "k_femalePerson_walk0",
   "k_femalePerson_walk1",
   "k_femalePerson_walk2",
   "k_femalePerson_walk3",
   "k_femalePerson_jump",
   "k_femalePerson_cheer0",
   "k_femalePerson_cheer1"
  ]
 },
 {
  "id": "k_femalePerson_walk0",
  "name": "Girl",
  "genre": "People",
  "extra": true,
  "n": 2
 },
 {
  "id": "k_femalePerson_walk1",
  "name": "Girl",
  "genre": "People",
  "extra": true,
  "n": 3
 },
 {
  "id": "k_femalePerson_walk2",
  "name": "Girl",
  "genre": "People",
  "extra": true,
  "n": 4
 },
 {
  "id": "k_femalePerson_walk3",
  "name": "Girl",
  "genre": "People",
  "extra": true,
  "n": 5
 },
 {
  "id": "k_femalePerson_jump",
  "name": "Girl",
  "genre": "People",
  "extra": true,
  "n": 6
 },
 {
  "id": "k_femalePerson_cheer0",
  "name": "Girl",
  "genre": "People",
  "extra": true,
  "n": 7
 },
 {
  "id": "k_femalePerson_cheer1",
  "name": "Girl",
  "genre": "People",
  "extra": true,
  "n": 8
 },
 {
  "id": "k_malePerson_idle",
  "name": "Boy",
  "genre": "People",
  "more": [
   "k_malePerson_walk0",
   "k_malePerson_walk1",
   "k_malePerson_walk2",
   "k_malePerson_walk3",
   "k_malePerson_jump",
   "k_malePerson_cheer0",
   "k_malePerson_cheer1"
  ]
 },
 {
  "id": "k_malePerson_walk0",
  "name": "Boy",
  "genre": "People",
  "extra": true,
  "n": 2
 },
 {
  "id": "k_malePerson_walk1",
  "name": "Boy",
  "genre": "People",
  "extra": true,
  "n": 3
 },
 {
  "id": "k_malePerson_walk2",
  "name": "Boy",
  "genre": "People",
  "extra": true,
  "n": 4
 },
 {
  "id": "k_malePerson_walk3",
  "name": "Boy",
  "genre": "People",
  "extra": true,
  "n": 5
 },
 {
  "id": "k_malePerson_jump",
  "name": "Boy",
  "genre": "People",
  "extra": true,
  "n": 6
 },
 {
  "id": "k_malePerson_cheer0",
  "name": "Boy",
  "genre": "People",
  "extra": true,
  "n": 7
 },
 {
  "id": "k_malePerson_cheer1",
  "name": "Boy",
  "genre": "People",
  "extra": true,
  "n": 8
 },
 {
  "id": "k_robot_idle",
  "name": "Robot",
  "genre": "Fantasy",
  "more": [
   "k_robot_walk0",
   "k_robot_walk1",
   "k_robot_walk2",
   "k_robot_walk3",
   "k_robot_jump",
   "k_robot_cheer0",
   "k_robot_cheer1"
  ]
 },
 {
  "id": "k_robot_walk0",
  "name": "Robot",
  "genre": "Fantasy",
  "extra": true,
  "n": 2
 },
 {
  "id": "k_robot_walk1",
  "name": "Robot",
  "genre": "Fantasy",
  "extra": true,
  "n": 3
 },
 {
  "id": "k_robot_walk2",
  "name": "Robot",
  "genre": "Fantasy",
  "extra": true,
  "n": 4
 },
 {
  "id": "k_robot_walk3",
  "name": "Robot",
  "genre": "Fantasy",
  "extra": true,
  "n": 5
 },
 {
  "id": "k_robot_jump",
  "name": "Robot",
  "genre": "Fantasy",
  "extra": true,
  "n": 6
 },
 {
  "id": "k_robot_cheer0",
  "name": "Robot",
  "genre": "Fantasy",
  "extra": true,
  "n": 7
 },
 {
  "id": "k_robot_cheer1",
  "name": "Robot",
  "genre": "Fantasy",
  "extra": true,
  "n": 8
 },
 {
  "id": "k_zombie_idle",
  "name": "Zombie",
  "genre": "Fantasy",
  "more": [
   "k_zombie_walk0",
   "k_zombie_walk1",
   "k_zombie_walk2",
   "k_zombie_walk3",
   "k_zombie_jump",
   "k_zombie_cheer0",
   "k_zombie_cheer1"
  ]
 },
 {
  "id": "k_zombie_walk0",
  "name": "Zombie",
  "genre": "Fantasy",
  "extra": true,
  "n": 2
 },
 {
  "id": "k_zombie_walk1",
  "name": "Zombie",
  "genre": "Fantasy",
  "extra": true,
  "n": 3
 },
 {
  "id": "k_zombie_walk2",
  "name": "Zombie",
  "genre": "Fantasy",
  "extra": true,
  "n": 4
 },
 {
  "id": "k_zombie_walk3",
  "name": "Zombie",
  "genre": "Fantasy",
  "extra": true,
  "n": 5
 },
 {
  "id": "k_zombie_jump",
  "name": "Zombie",
  "genre": "Fantasy",
  "extra": true,
  "n": 6
 },
 {
  "id": "k_zombie_cheer0",
  "name": "Zombie",
  "genre": "Fantasy",
  "extra": true,
  "n": 7
 },
 {
  "id": "k_zombie_cheer1",
  "name": "Zombie",
  "genre": "Fantasy",
  "extra": true,
  "n": 8
 },
 {
  "id": "k_fish_blue",
  "name": "Blue fish",
  "genre": "Animals"
 },
 {
  "id": "k_fish_green",
  "name": "Green fish",
  "genre": "Animals"
 },
 {
  "id": "k_fish_orange",
  "name": "Orange fish",
  "genre": "Animals"
 },
 {
  "id": "k_fish_pink",
  "name": "Pink fish",
  "genre": "Animals"
 },
 {
  "id": "k_fish_red",
  "name": "Red fish",
  "genre": "Animals"
 },
 {
  "id": "k_fish_brown",
  "name": "Brown fish",
  "genre": "Animals"
 },
 {
  "id": "k_playerShip1_blue",
  "name": "Blue jet",
  "genre": "Space"
 },
 {
  "id": "k_playerShip2_green",
  "name": "Green jet",
  "genre": "Space"
 },
 {
  "id": "k_playerShip3_red",
  "name": "Red jet",
  "genre": "Space"
 },
 {
  "id": "k_ufoBlue",
  "name": "Blue UFO",
  "genre": "Space"
 },
 {
  "id": "k_ufoGreen",
  "name": "Green UFO",
  "genre": "Space"
 },
 {
  "id": "k_ufoRed",
  "name": "Red UFO",
  "genre": "Space"
 },
 {
  "id": "k_enemyBlack1",
  "name": "Alien ship",
  "genre": "Space"
 },
 {
  "id": "k_meteorBrown_big1",
  "name": "Meteor",
  "genre": "Space"
 },
 {
  "id": "k_star_gold",
  "name": "Gold star",
  "genre": "Space"
 }
];
export const LIB_BACKDROPS: readonly LibBackdrop[] = [
 {
  "id": "k_backgroundColorGrass",
  "name": "Green hills",
  "genre": "Nature"
 },
 {
  "id": "k_backgroundColorForest",
  "name": "Pine forest",
  "genre": "Nature"
 },
 {
  "id": "k_backgroundColorFall",
  "name": "Autumn",
  "genre": "Nature"
 },
 {
  "id": "k_backgroundColorDesert",
  "name": "Sand dunes",
  "genre": "Nature"
 },
 {
  "id": "k_backgroundCastles",
  "name": "Castle hills",
  "genre": "Nature"
 },
 {
  "id": "k_backgroundForest",
  "name": "Misty forest",
  "genre": "Nature"
 },
 {
  "id": "k_backgroundDesert",
  "name": "Palm desert",
  "genre": "Nature"
 },
 {
  "id": "k_backgroundEmpty",
  "name": "Cloudy sky",
  "genre": "Nature"
 }
];
