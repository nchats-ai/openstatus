import { cn } from "@openstatus/ui/lib/utils";
import LocalFont from "next/font/local";

// the status page's frame: local files, as the policy allows 'self' only
const montserrat = LocalFont({
  src: "../../public/fonts/montserrat-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--sp-montserrat",
});

const roboto = LocalFont({
  src: [
    { path: "../../public/fonts/roboto-latin-400-normal.woff2", weight: "400" },
    { path: "../../public/fonts/roboto-latin-500-normal.woff2", weight: "500" },
    { path: "../../public/fonts/roboto-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--sp-roboto",
});

export const boardFonts = cn(montserrat.variable, roboto.variable);
