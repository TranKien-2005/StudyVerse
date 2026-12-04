import { theme } from "antd";
import type { ThemeConfig } from "antd";

export type Appearance = "light" | "dark";
/**
 * Bảng màu "Giấy vở": Sáng (mặc định) và Tối. Giữ khớp với token CSS trong `app/globals.css`.
 * Ant Design suy ra màu hover/active từ màu nền đục, nên các ô ở đây đục. `primary` là màu nền nút (chữ trắng ≥ 4.5:1);
 * `accent` dùng cho liên kết, viền focus.
 */
const palette = {
  dark: {
    primary: "#12866b", primaryHover: "#159877", accent: "#5fd3ad", link: "#84e0c2", soft: "#1c3a31",
    canvas: "#0f1110", surface: "#171a19", elevated: "#1e2221", field: "#141716",
    text: "#eef0ee", muted: "#a3aaa6", border: "#2b302e", borderSoft: "#222725", hoverBorder: "#3d4441",
    success: "#5fd3ad", error: "#ff8f86", errorText: "#ff9a90", warning: "#f3b27e",
  },
  light: {
    primary: "#0e7a63", primaryHover: "#0a6150", accent: "#0e7a63", link: "#0a6150", soft: "#e2efe9",
    canvas: "#efeee9", surface: "#fbfaf7", elevated: "#ffffff", field: "#ffffff",
    text: "#15171a", muted: "#5d6166", border: "#dcdbd5", borderSoft: "#e7e6e0", hoverBorder: "#c4c3bc",
    success: "#0e7a63", error: "#b3261e", errorText: "#b3261e", warning: "#9a4a12",
  },
} as const;

export function themeFor(mode: Appearance): ThemeConfig {
  const dark = mode === "dark";
  const c = palette[mode];
  const popupShadow = dark
    ? "0 0 0 1px rgba(255,255,255,.07), 0 24px 60px -18px rgba(0,0,0,.85)"
    : "0 0 0 1px rgba(21,23,26,.06), 0 2px 6px rgba(21,23,26,.04), 0 24px 60px -24px rgba(21,23,26,.35)";
  const ring = dark ? "0 0 0 3px rgba(95,211,173,.3)" : "0 0 0 3px rgba(14,122,99,.2)";
  return {
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: c.primary,
      colorPrimaryBorder: c.accent,
      colorLink: c.link,
      colorInfo: c.primary,
      colorBgLayout: c.canvas,
      colorBgContainer: c.field,
      colorBgElevated: c.elevated,
      colorBorder: c.border,
      colorBorderSecondary: c.borderSoft,
      colorSplit: c.borderSoft,
      colorText: c.text,
      colorTextHeading: c.text,
      colorTextSecondary: c.muted,
      colorTextPlaceholder: c.muted,
      colorTextDescription: c.muted,
      colorTextQuaternary: c.muted,
      colorSuccessText: c.success,
      colorErrorText: c.errorText,
      colorWarningText: c.warning,
      colorError: c.error,
      colorFillTertiary: dark ? "rgba(255,255,255,.06)" : "rgba(21,23,26,.045)",
      colorFillQuaternary: dark ? "rgba(255,255,255,.04)" : "rgba(21,23,26,.03)",
      controlItemBgActive: c.soft,
      controlItemBgActiveHover: c.soft,
      controlOutline: dark ? "rgba(95,211,173,.3)" : "rgba(14,122,99,.2)",
      controlHeight: 42,
      controlHeightSM: 32,
      controlHeightLG: 48,
      borderRadius: 12,
      borderRadiusSM: 9,
      borderRadiusLG: 20,
      borderRadiusXS: 6,
      fontSize: 15,
      fontWeightStrong: 650,
      lineWidthFocus: 2,
      boxShadow: popupShadow,
      boxShadowSecondary: popupShadow,
      fontFamily: '"Plus Jakarta Sans Variable", system-ui, sans-serif',
      motion: false,
    },
    components: {
      Button: {
        colorPrimaryHover: c.primaryHover,
        primaryColor: "#ffffff",
        fontWeight: 600,
        defaultShadow: "none",
        primaryShadow: dark ? "0 8px 22px -12px rgba(18,134,107,.9)" : "0 8px 20px -12px rgba(14,122,99,.7)",
        dangerShadow: "none",
        defaultBg: dark ? "rgba(255,255,255,.05)" : "#ffffff",
        defaultBorderColor: c.border,
        defaultColor: c.text,
        defaultHoverBg: dark ? "rgba(255,255,255,.09)" : "#ffffff",
        defaultHoverBorderColor: c.hoverBorder,
        defaultHoverColor: c.text,
        defaultActiveBg: dark ? "rgba(255,255,255,.12)" : "#f1f0eb",
        textTextColor: c.muted,
        textTextHoverColor: c.text,
        textHoverBg: dark ? "rgba(255,255,255,.07)" : "rgba(21,23,26,.05)",
        paddingInline: 18,
      },
      Input: { activeShadow: ring, hoverBorderColor: c.hoverBorder, activeBorderColor: c.accent },
      InputNumber: { activeShadow: ring, hoverBorderColor: c.hoverBorder, activeBorderColor: c.accent },
      DatePicker: { activeShadow: ring, hoverBorderColor: c.hoverBorder, activeBorderColor: c.accent },
      Select: {
        optionSelectedBg: c.soft,
        optionSelectedColor: c.text,
        optionActiveBg: dark ? "rgba(255,255,255,.06)" : "rgba(14,122,99,.06)",
        activeOutlineColor: dark ? "rgba(95,211,173,.3)" : "rgba(14,122,99,.2)",
        activeBorderColor: c.accent,
        hoverBorderColor: c.hoverBorder,
      },
      Segmented: {
        trackBg: dark ? "rgba(0,0,0,.28)" : "rgba(21,23,26,.06)",
        trackPadding: 3,
        itemColor: c.muted,
        itemHoverColor: c.text,
        itemHoverBg: "transparent",
        itemSelectedBg: dark ? "#2a302d" : "#ffffff",
        itemSelectedColor: c.text,
      },
      Checkbox: { colorPrimary: c.primary, colorPrimaryHover: c.primaryHover },
      Modal: { contentBg: c.elevated, headerBg: c.elevated, titleFontSize: 19 },
      Drawer: { colorBgElevated: dark ? "#121514" : "#f6f5f1" },
      Card: { headerFontSize: 16, bodyPadding: 20 },
      Progress: { remainingColor: dark ? "rgba(255,255,255,.08)" : "rgba(21,23,26,.07)", defaultColor: c.accent },
      Switch: { handleShadow: "0 1px 3px rgba(0,0,0,.35)" },
      Tooltip: { colorBgSpotlight: dark ? "#2a302d" : "#15171a" },
      Tag: { defaultBg: dark ? "rgba(255,255,255,.06)" : "rgba(21,23,26,.05)" },
    },
  };
}
