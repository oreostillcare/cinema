export const DEFAULT_PROFILE = "home";
export const avatarColors = {
  iris: "#8179ed", teal: "#309c9f", rose: "#c96085", amber: "#bd8741", blue: "#5686d4", leaf: "#679663",
} as const;
export type Avatar = keyof typeof avatarColors;
export type CinemaProfile = { id: string; name: string; avatar: Avatar };
export const profileIdValid = (id: unknown): id is string => typeof id === "string" && (id === DEFAULT_PROFILE || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id));
export const avatarValid = (avatar: unknown): avatar is Avatar => typeof avatar === "string" && Object.hasOwn(avatarColors, avatar);
