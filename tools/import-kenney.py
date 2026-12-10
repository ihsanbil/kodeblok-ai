#!/usr/bin/env python3
"""Build EduBlock's library pictures from Kenney packs (CC0, https://kenney.nl).

Usage: python3 -I tools/import-kenney.py <folder with the unzipped packs> <repo root>
Each pack is unzipped into its own subfolder named after the pack (e.g. animal-pack-remastered/).
Writes public/library/{sprites,backdrops}/*.png and src/assets/library.ts. Needs Pillow."""
import json, os, sys
from PIL import Image

SRC, ROOT = sys.argv[1], sys.argv[2]
OUT = os.path.join(ROOT, 'public', 'library')
SIDE = 160  # costumes are drawn 80x80 at size 100: twice that for sharp screens

ANIMALS = 'bear buffalo chick chicken cow crocodile dog duck elephant frog giraffe goat gorilla hippo horse monkey moose narwhal owl panda parrot penguin pig rabbit rhino sloth snake walrus whale zebra'.split()
CHARS = {'Female adventurer': ('femaleAdventurer', 'Adventurer girl'), 'Male adventurer': ('maleAdventurer', 'Adventurer boy'),
         'Female person': ('femalePerson', 'Girl'), 'Male person': ('malePerson', 'Boy'), 'Robot': ('robot', 'Robot'), 'Zombie': ('zombie', 'Zombie')}
POSES = ['idle', 'walk0', 'walk1', 'walk2', 'walk3', 'jump', 'cheer0', 'cheer1']
FISH = ['blue', 'green', 'orange', 'pink', 'red', 'brown']
SHIPS = [('playerShip1_blue', 'Blue jet'), ('playerShip2_green', 'Green jet'), ('playerShip3_red', 'Red jet'),
         ('ufoBlue', 'Blue UFO'), ('ufoGreen', 'Green UFO'), ('ufoRed', 'Red UFO'), ('Enemies/enemyBlack1', 'Alien ship'),
         ('Meteors/meteorBrown_big1', 'Meteor'), ('Power-ups/star_gold', 'Gold star')]
BDS = [('backgroundColorGrass', 'Green hills'), ('backgroundColorForest', 'Pine forest'), ('backgroundColorFall', 'Autumn'),
       ('backgroundColorDesert', 'Sand dunes'), ('backgroundCastles', 'Castle hills'), ('backgroundForest', 'Misty forest'),
       ('backgroundDesert', 'Palm desert'), ('backgroundEmpty', 'Cloudy sky')]
SPACE = []  # the pack's space tiles are almost plain dark; EduBlock has its own space backdrop

def square(im):
    im = im.convert('RGBA')
    box = im.getbbox()
    if box: im = im.crop(box)
    s = max(im.size)
    sq = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
    return sq.resize((SIDE, SIDE), Image.LANCZOS)

def save(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.quantize(colors=128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(path, optimize=True)

sprites, backdrops = [], []
def sprite(id, name, genre, file, more=None, hidden=False, n=0):
    save(square(Image.open(os.path.join(SRC, file))), os.path.join(OUT, 'sprites', id + '.png'))
    e = {'id': id, 'name': name, 'genre': genre}
    if more: e['more'] = more
    if hidden: e['extra'] = True
    if n: e['n'] = n  # costume number, shown after the name
    sprites.append(e)

# names our own sprites already use get a different one, so no two library pictures share a name
RENAME = {'chick': 'Baby chick', 'duck': 'Green duck', 'panda': 'Big panda', 'penguin': 'Blue penguin', 'rabbit': 'Grey rabbit'}
for a in ANIMALS:
    sprite('k_' + a, RENAME.get(a, a.capitalize()), 'Animals', f'animal-pack-remastered/PNG/Round/{a}.png')
for folder, (key, name) in CHARS.items():
    ids = [f'k_{key}_{p}' for p in POSES]
    genre = 'Fantasy' if key in ('robot', 'zombie') else 'People'
    for i, p in enumerate(POSES):
        sprite(ids[i], name, genre, f'toon-characters/{folder}/PNG/Poses HD/character_{key}_{p}.png',
               ids[1:] if i == 0 else None, i > 0, i + 1 if i else 0)
for f in FISH:
    sprite('k_fish_' + f, f.capitalize() + ' fish', 'Animals', f'fish-pack/PNG/Double/fish_{f}.png')
for f, name in SHIPS:
    sprite('k_' + f.split('/')[-1], name, 'Space', f'space-shooter-remastered/PNG/{f}.png')

def bd(id, name, genre, im):
    w, h = im.size
    if w / h > 4 / 3: im = im.crop(((w - h * 4 // 3) // 2, 0, (w + h * 4 // 3) // 2, h))
    else: im = im.crop((0, h - w * 3 // 4, w, h))  # keep the ground
    path = os.path.join(OUT, 'backdrops', id + '.png')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.convert('RGB').resize((960, 720), Image.LANCZOS).quantize(colors=128, dither=Image.Dither.NONE).save(path, optimize=True)
    backdrops.append({'id': id, 'name': name, 'genre': genre})
for f, name in BDS:
    bd('k_' + f, name, 'Nature', Image.open(os.path.join(SRC, f'background-elements-remastered/Backgrounds/{f}.png')))
for f, name in SPACE:
    tile = Image.open(os.path.join(SRC, f'space-shooter-remastered/Backgrounds/{f}.png')).convert('RGB')
    big = Image.new('RGB', (1024, 768))
    for x in range(0, 1024, tile.width):
        for y in range(0, 768, tile.height): big.paste(tile, (x, y))
    bd('k_space_' + f, name, 'Space', big)

with open(os.path.join(ROOT, 'src', 'assets', 'library.ts'), 'w') as o:
    o.write('/* Library pictures from Kenney packs (CC0, https://kenney.nl), made by tools/import-kenney.py.\n'
            '   The files are in public/library/; the license is public/library/LICENSE-Kenney.txt. Do not edit by hand. */\n')
    o.write('export interface LibSprite { id: string; name: string; genre: string; more?: string[]; extra?: boolean; n?: number }\n')
    o.write('export interface LibBackdrop { id: string; name: string; genre: string }\n')
    o.write('export const LIB_SPRITES: readonly LibSprite[] = ' + json.dumps(sprites, indent=1) + ';\n')
    o.write('export const LIB_BACKDROPS: readonly LibBackdrop[] = ' + json.dumps(backdrops, indent=1) + ';\n')
print(len(sprites), 'sprites,', len(backdrops), 'backdrops')
