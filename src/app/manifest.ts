import type { MetadataRoute } from "next";

/** Lets Android add the app to the home screen with its own icon and no browser bars. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kitchen Stock",
    short_name: "Kitchen Stock",
    description: "Our kitchen stock list, inventory counts and grocery shopping lists.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [192, 512].flatMap((size) =>
      (["any", "maskable"] as const).map((purpose) => ({
        src: `/icons/icon-${size}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose,
      })),
    ),
  };
}
