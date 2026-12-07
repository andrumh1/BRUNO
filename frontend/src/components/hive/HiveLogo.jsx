import React from "react";
import { HIVE_LOGO, HIVE_LOGO_LG } from "@/lib/hive";

// Icono oficial de HIVE: el archivo del dueño («hive ICONO.png», icono peludo amarillo con la H) tal cual, reescalado para botones.
export const HiveLogo = ({ className = "w-5 h-5", large = false, ...rest }) => (
  <img src={large ? HIVE_LOGO_LG : HIVE_LOGO} alt="HIVE" draggable={false} className={`${className} object-contain select-none`} data-testid="hive-logo" {...rest} />
);
