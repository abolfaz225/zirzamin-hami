// داده‌های بازی. برای افزودن شخصیت، دشمن یا مرحله فقط همین فایل را ویرایش کنید.

export const CHARACTERS = [
  { id: 'hami', name: 'حامی', description: 'متعادل. با فریاد، دشمن را چند لحظه میخکوب می‌کند.',
    health: 100, speed: 3.6, keyRadius: 2.0, keyGlow: 1,
    ability: { type: 'stun', name: 'فریاد', duration: 3, cooldown: 20, range: 9 } },
  { id: 'runner', name: 'دونده', description: 'سریع اما شکننده. جهش سرعت دارد.',
    health: 70, speed: 4.4, keyRadius: 2.0, keyGlow: 1,
    ability: { type: 'sprint', name: 'جهش', duration: 3, cooldown: 14, multiplier: 1.5 } },
  { id: 'tank', name: 'جان‌سخت', description: 'کند اما مقاوم. سپرش بیشتر آسیب را می‌گیرد.',
    health: 160, speed: 3.1, keyRadius: 2.0, keyGlow: 1,
    ability: { type: 'shield', name: 'سپر', duration: 5, cooldown: 22, damageScale: 0.25 } },
  { id: 'seeker', name: 'جست‌وجوگر', description: 'کلید را درخشان‌تر می‌بیند، از دورتر برمی‌دارد و مسیرش را حس می‌کند.',
    health: 90, speed: 3.6, keyRadius: 3.2, keyGlow: 3,
    ability: { type: 'sense', name: 'حس ششم', duration: 8, cooldown: 15 } },
];

export const ENEMIES = {
  shadow: {
    name: 'سایه', behavior: 'hunter',
    patrolSpeed: 1.4, chaseSpeed: 2.9, rageMultiplier: 1.03, // پس از برداشتن کلید
    detectRange: 13, hearRange: 4, loseTime: 5,
    attackRange: 1.3, damage: 22, attackCooldown: 1.4, radius: 0.4,
    skin: 0x17120f, eyes: 0xff2200,
  },
};

// راهنمای نقشه: # دیوار، . کف، P شروع بازیکن، E شروع دشمن، D در خروجی،
// K محل احتمالی کلید، C جعبه، B بشکه، L چراغ، F چراغ چشمک‌زن
export const LEVELS = [
  {
    id: 'basement-1', name: 'زیرزمین قدیمی', cell: 3, height: 3.2, enemy: 'shadow', graceTime: 6,
    map: [
      '###############',
      '#P..#..K..#..K#',
      '#.L.#.##C.#.L.#',
      '#...#.##..F...#',
      '##.##....####.#',
      '#..C..L#....#.#',
      '#.####.#.##.#.#',
      '#.#K.F...#B...#',
      '#.#.##.#.#.##.#',
      '#...B#.#L..#E.#',
      '#.##...###...L#',
      '#K.F.#.....#..#',
      '#######D#######',
    ],
  },
];

export const QUALITY = {
  low: { pixelRatio: 1, shadows: 0, shadowSize: 512, dust: 0 },
  medium: { pixelRatio: 1.5, shadows: 2, shadowSize: 512, dust: 150 },
  high: { pixelRatio: 2, shadows: 4, shadowSize: 1024, dust: 400 },
};

export const DEFAULT_SETTINGS = { quality: 'medium', brightness: 1.3, sensitivity: 1, volume: 0.7, character: 'hami' };

// برای استفاده از فایل صوتی اختصاصی، مسیرش را این‌جا بنویسید (مثلاً 'assets/sounds/hurt.mp3').
// تا وقتی null باشد صدای مصنوعی ساخته می‌شود.
export const SOUND_FILES = { pickup: null, hurt: null, door: null, growl: null, ability: null, music: null };
