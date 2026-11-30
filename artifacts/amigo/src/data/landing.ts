export type LandingEvent = {
  title: string;
  category: string;
  location: string;
  date: string;
  image: string;
  going: number;
  lookingForBuddy: number;
};

export const landingEvents: LandingEvent[] = [
  {
    title: "Yeh Jawaani Hai Deewani: Fan Screening",
    category: "Movies",
    location: "PVR Una",
    date: "Sat, 18 May",
    image:
      "https://wallpapers.oneindia.com/ph-1024x768/2013/04/yeh-jawaani-hai-deewani_1365407670.jpg",
    going: 86,
    lookingForBuddy: 12,
  },
  {
    title: "Weeknd Concert",
    category: "Music",
    location: "City Garden",
    date: "Fri, 24 May",
    image:
      "https://wallpaperaccess.com/full/10829979.jpg",
    going: 64,
    lookingForBuddy: 9,
  },
  {
    title: "IND v NZ T20 Match",
    category: "Sports",
    location: "Dharamshala Cricket Stadium",
    date: "Sun, 26 Nov",
    image:
      "https://img1.hscicdn.com/image/upload/f_auto,t_ds_w_1200,q_50/lsci/db/PICTURES/CMS/369700/369704.jpg",
    going: 42,
    lookingForBuddy: 7,
  },
  {
    title: "India's Got Latent",
    category: "Comedy",
    location: "Habiteat Comedy Club",
    date: "Sat, 14 Nov",
    image:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQ0mPucceY1N0hVUtfOemM3QarJ4mq0gOK2lgxoDKL3Ud6B2Pmn2Yj4uQT8&s=10",
    going: 71,
    lookingForBuddy: 14,
  },
  {
    title: "Art & Coffee Evening",
    category: "Art",
    location: "Studio 21",
    date: "Sun, 26 Nov",
    image:
      "https://cdn.dribbble.com/userupload/47724218/file/e1cc1516d27f4ce4d3f3055e1105ea88.png?resize=752x&vertical=center",
    going: 35,
    lookingForBuddy: 6,
  },
];

export const landingCategories = [
  {
    label: "Music",
    emoji: "♫",
  },
  {
    label: "Movies",
    emoji: "▣",
  },
  {
    label: "Sports",
    emoji: "⚽",
  },
  {
    label: "Food",
    emoji: "☕",
  },
  {
    label: "Art",
    emoji: "🎨",
  },
  {
    label: "Gaming",
    emoji: "🎮",
  },

  {
    label: "Comedy",
    emoji: "😂",
  }
];