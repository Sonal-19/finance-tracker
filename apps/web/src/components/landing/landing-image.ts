export const landingImage = (name: string) => ({
  src: `/images/${name}.webp`,
  srcSet: `/images/${name}-640.webp 640w, /images/${name}.webp 1200w`,
});

export const FIRST_HERO = "piggy-bank";
