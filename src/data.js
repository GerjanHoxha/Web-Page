export const defaultStats = {
  power: 3250000000, // stored as a whole number, shown in millions (3250M)
  currentKvk: 7,
  kvkWon: 5
};

// Default council portraits: free Viking reenactment photos from Unsplash (Unsplash License),
// stored at 4K width (3840px). The council page shows a lighter copy; see displayPhoto in main.js.
export const councilPhotos = [
  'https://images.unsplash.com/photo-1772920908850-75f9c051fc2a?auto=format&fit=crop&w=3840&q=90',
  'https://images.unsplash.com/photo-1783479333319-fa8d7a586358?auto=format&fit=crop&w=3840&q=90',
  'https://images.unsplash.com/photo-1767128312636-de243003b0fe?auto=format&fit=crop&w=3840&q=90',
  'https://images.unsplash.com/photo-1760954185909-772b3d386550?auto=format&fit=crop&w=3840&q=90',
  'https://images.unsplash.com/photo-1689009548609-ae74f9b01022?auto=format&fit=crop&w=3840&q=90',
  'https://images.unsplash.com/photo-1689009546647-199fc098ff61?auto=format&fit=crop&w=3840&q=90',
  'https://images.unsplash.com/photo-1525540796810-55f9fbc5592f?auto=format&fit=crop&w=3840&q=90',
  'https://images.unsplash.com/photo-1663387313289-066c8d82f4ce?auto=format&fit=crop&w=3840&q=90',
];

export const leaders = [
  {
    id: 1,
    name: 'Odin_The_Allfather',
    role: 'King of Kingdom 500',
    alliance: 'xHTx',
    photo: 'https://images.unsplash.com/photo-1772920908850-75f9c051fc2a?auto=format&fit=crop&w=3840&q=90',
    avatar: '👑',
    desc: 'Supreme Strategist & Kingdom Leader'
  },
  {
    id: 2,
    name: 'Freya_Valkyrie',
    role: 'Queen / Chief Diplomat',
    alliance: 'xHTx',
    photo: 'https://images.unsplash.com/photo-1783479333319-fa8d7a586358?auto=format&fit=crop&w=3840&q=90',
    avatar: '🛡️',
    desc: 'Foreign Affairs, Treaties & Alliances'
  },
  {
    id: 3,
    name: 'Ragnar_Ironclad',
    role: 'High War Marshal',
    alliance: 'xVGx',
    photo: 'https://images.unsplash.com/photo-1767128312636-de243003b0fe?auto=format&fit=crop&w=3840&q=90',
    avatar: '⚔️',
    desc: 'KvK Rally Commander & Gate Offense'
  },
  {
    id: 4,
    name: 'Bjorn_Ironside',
    role: 'Rune Architect',
    alliance: 'xNKx',
    photo: 'https://images.unsplash.com/photo-1760954185909-772b3d386550?auto=format&fit=crop&w=3840&q=90',
    avatar: '⚡',
    desc: 'Shrine Rotation & Tech Management'
  },
  {
    id: 5,
    name: 'Lagertha_Shield',
    role: 'Vanguard Commander',
    alliance: 'xVGx',
    photo: 'https://images.unsplash.com/photo-1689009548609-ae74f9b01022?auto=format&fit=crop&w=3840&q=90',
    avatar: '🪓',
    desc: 'Garrison Defense & Reinforcements'
  },
  {
    id: 6,
    name: 'Ivar_Boneless',
    role: 'Siege Mastermind',
    alliance: 'xHTx',
    photo: 'https://images.unsplash.com/photo-1689009546647-199fc098ff61?auto=format&fit=crop&w=3840&q=90',
    avatar: '🏹',
    desc: 'Tactical Scout & Artillery Rallies'
  },
  {
    id: 7,
    name: 'Sigurd_SnakeEye',
    role: 'High Council Member',
    alliance: 'xNKx',
    photo: 'https://images.unsplash.com/photo-1525540796810-55f9fbc5592f?auto=format&fit=crop&w=3840&q=90',
    avatar: '👁️',
    desc: 'Internal Affairs & Loot Council'
  },
  {
    id: 8,
    name: 'Harald_Fairhair',
    role: 'Academy Commandant',
    alliance: 'xRAx',
    photo: 'https://images.unsplash.com/photo-1663387313289-066c8d82f4ce?auto=format&fit=crop&w=3840&q=90',
    avatar: '📜',
    desc: 'Training New Warriors & Recruits'
  }
];

export const generate80Players = () => [];

export const initialPlayers = [];

export const initialChatMessages = [];

export const initialActivityFeed = [];

export const channels = [
  { icon: '💬', title: 'Discord War Room', desc: 'Live voice coordination during rallies, KvK gates, and dragon shrines.', link: 'discord.gg/kingdom500' },
  { icon: '📨', title: 'In-Game Mail System', desc: 'Official kingdom notices, title requests, and rally announcements.', link: '#' },
  { icon: '✈️', title: 'Telegram Emergency', desc: '24/7 instant alerts for unexpected defense runs and emergency mobilization.', link: 't.me/k500viking' },
  { icon: '🌐', title: 'Global Timezones', desc: 'Dedicated leadership coverage for NA, EU, and Asian timezones.', link: '#' }
];

// Official Viking Rise promotional images, linked from the official site (vikingrise.igg.com). © IGG.
// Used when the admin has not saved a gallery yet; replace them in Council Hall > Gallery.
export const defaultGallery = [
  { url: 'https://statics.9458.com/game/1131/news/2023/07/28/080916_64c3bdfcc8a459463.jpg', caption: 'Viking Rise' },
  { url: 'https://statics.9458.com/game/1131/news/2023/07/28/080937_64c3be11baa769431.jpg', caption: 'Viking Rise' },
  { url: 'https://statics.9458.com/game/1131/news/2023/07/28/080956_64c3be240bf707840.jpg', caption: 'Viking Rise' },
  { url: 'https://statics.9458.com/game/1131/news/2023/07/28/081013_64c3be35d2b563348.jpg', caption: 'Viking Rise' },
  { url: 'https://statics.9458.com/game/1131/news/2023/07/28/081030_64c3be465bfff7768.jpg', caption: 'Viking Rise' },
  { url: 'https://statics-global.igg.com/assets/nc/vr/2023/official-site-v2/prod/assets/m-bg-fs.jpg', caption: 'Viking Rise' },
  { url: 'https://statics-global.igg.com/game/news/2025/02/06/023428_67a466046959c4296.jpg', caption: 'Viking Rise' }
];
