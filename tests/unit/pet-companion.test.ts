import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CinemaPetArt from '../../src/components/pet/cinema-pet-art';
import {
  PET_LEVEL_XP,
  PET_STAGE_LEVELS,
  PET_STAGE_NAMES,
  PET_FORM_DETAILS,
  PET_ITEMS,
  parseOwnedItems,
  petProgress,
  petStageName,
} from '../../src/lib/cinema-pet';
import {
  PET_INTERACTIONS,
  petReaction,
  petMutationReaction,
  petTicketProgress,
} from '../../src/lib/pet-companion';

test('twelve distinct named forms preserve every existing XP threshold and the earned finale', () => {
  assert.deepEqual(
    PET_LEVEL_XP,
    [0, 30, 80, 160, 280, 440, 650, 950, 1350, 1900, 2600, 3500],
  );
  assert.equal(PET_STAGE_NAMES.length, 12);
  assert.equal(new Set(PET_STAGE_NAMES).size, 12);
  assert.equal(PET_FORM_DETAILS.length, 12);
  for (const [index, level] of PET_STAGE_LEVELS.entries()) {
    assert.equal(level, index + 1);
    assert.equal(petProgress(PET_LEVEL_XP[index]).stage, index);
    if (index)
      assert.equal(petProgress(PET_LEVEL_XP[index] - 1).stage, index - 1);
  }
  assert.equal(petStageName(3500, 'director'), 'Режиссёр легенд');
  assert.equal(petStageName(3500, 'monster'), 'Кино-монстр');
});
test('both branches render all twelve layered vector forms with an accessible name and no autoplay by default', () => {
  const layers = [];
  for (const branch of ['director', 'monster'] as const)
    for (const [index, xp] of PET_LEVEL_XP.entries()) {
      const svg = renderToStaticMarkup(
        createElement(CinemaPetArt, { experience: xp, branch, name: 'Друг' }),
      );
      assert.match(svg, /role="img"/);
      assert(svg.includes(petStageName(xp, branch)));
      assert(svg.includes(`data-form="${index + 1}"`));
      assert.match(svg, /pet-art-still/);
      assert.match(svg, /pet-eyes/);
      assert.match(svg, /radialGradient/);
      layers.push(svg);
    }
  assert.equal(new Set(layers).size, 24);
  const director = renderToStaticMarkup(
    createElement(CinemaPetArt, { experience: 3500, branch: 'director' }),
  );
  const monster = renderToStaticMarkup(
    createElement(CinemaPetArt, { experience: 3500, branch: 'monster' }),
  );
  assert.match(director, /pet-director-chair/);
  assert.match(monster, /pet-tail/);
});
test('free interactions have bounded reactions and never define wallet or experience rewards', () => {
  assert.equal(PET_INTERACTIONS.length, 6);
  for (const item of PET_INTERACTIONS) {
    assert.equal(petReaction(item.id).reply, item.reply);
    assert(item.duration >= 1000 && item.duration <= 4000);
    assert(!('cost' in item));
    assert(!('xp' in item));
    assert(!('popcorn' in item));
  }
  for (const kind of ['snack', 'catch', 'celebrate', 'pose', 'idle'] as const)
    assert(petReaction(kind).reply.length > 10);
  assert.equal(petMutationReaction({ action: 'care', kind: 'feed' }), 'snack');
  assert.equal(
    petMutationReaction({ action: 'buy', id: 'accessory:headphones' }),
    'pose',
  );
  assert.equal(petMutationReaction({ action: 'love' }), null);
  assert.equal(petMutationReaction({ action: 'catch' }), null);
});
test('the ticket game is bounded and keyboard-friendly: five fixed targets, no timer or economy', () => {
  assert.equal(petTicketProgress(-2).count, 0);
  assert.equal(petTicketProgress(NaN).count, 0);
  for (let i = 0; i < 5; i++) {
    const p = petTicketProgress(i);
    assert(!p.done);
    assert.equal(p.count, i);
    assert(
      p.spot.x >= 10 && p.spot.x <= 80 && p.spot.y >= 10 && p.spot.y <= 70,
    );
  }
  assert(petTicketProgress(5).done);
  assert.equal(petTicketProgress(100).count, 5);
});
test('new cosmetics use the existing server allowlist and all ten accessories have vector artwork', () => {
  const ids = [
    'accessory:scarf',
    'accessory:headphones',
    'accessory:flower',
    'accessory:wizard',
    'accessory:detective',
    'accessory:astronaut',
    'theme:velvet',
    'theme:garden',
    'theme:noir',
  ];
  assert.deepEqual(parseOwnedItems(JSON.stringify(ids)), ids);
  assert.deepEqual(parseOwnedItems('["accessory:script","theme:made-up"]'), []);
  for (const item of PET_ITEMS.filter((item) =>
    item.id.startsWith('accessory:'),
  )) {
    const accessory = item.id.split(':')[1];
    const svg = renderToStaticMarkup(
      createElement(CinemaPetArt, {
        experience: 280,
        branch: 'director',
        accessory,
      }),
    );
    const bare = renderToStaticMarkup(
      createElement(CinemaPetArt, { experience: 280, branch: 'director' }),
    );
    assert(svg.includes(`data-accessory="${accessory}"`));
    assert(svg.length > bare.length);
  }
});

test('final flavors have distinct topping/costume geometry, remain level-gated, and room details are earned', () => {
  const flavors = ['caramel', 'salt', 'cheese', 'chocolate', 'berry', 'rainbow'] as const;
  const renders = flavors.map(flavor => renderToStaticMarkup(createElement(CinemaPetArt, { experience:3500,branch:'director',flavor,scene:true,room:{lighting:4,sound:4,decor:4} })));
  for (let i=0;i<flavors.length;i++) {
    assert(renders[i].includes(`data-flavor-details="${flavors[i]}"`));
    assert(renders[i].includes('data-room="4-4-4"'));
    assert(renders[i].includes('pet-kernel-texture'));
    const early=renderToStaticMarkup(createElement(CinemaPetArt,{experience:950,branch:'monster',flavor:flavors[i]}));
    assert(!early.includes('data-flavor-details='),'cannot preview an earned flavor on a lower-level real form');
    assert(early.includes('data-flavor="classic"'));
  }
  assert.equal(new Set(renders).size,6);
  const base=renderToStaticMarkup(createElement(CinemaPetArt,{experience:3500,branch:'director',scene:true}));
  assert(!base.includes('data-room-lighting='));
});
