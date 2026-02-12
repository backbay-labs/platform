import { HoverTooltip } from "@/compat/oos-stubs";
import React from "react";

type IconProps = Omit<React.ComponentProps<"span">, "children">;

const MaskedIcon = ({ src, label, style, title, ...props }: IconProps & { src: string; label: string; title?: string }) => (
  <span
    role="img"
    aria-label={label}
    title={title || label}
    {...props}
    style={{
      display: "inline-block",
      width: "1.5em",
      height: "1.5em",
      verticalAlign: "middle",
      backgroundColor: "currentColor",
      maskImage: `url(${src})`,
      WebkitMaskImage: `url(${src})`,
      maskRepeat: "no-repeat",
      WebkitMaskRepeat: "no-repeat",
      maskPosition: "center",
      WebkitMaskPosition: "center",
      maskSize: "80%",
      WebkitMaskSize: "80%",
      ...style,
    }}
  />
);

export const MacLogo = (props: IconProps & { tooltip?: string }) => {
  const { tooltip = "macOS Desktop", ...iconProps } = props;
  return (
    <HoverTooltip content={tooltip} side="bottom" className="!z-[9999]">
      <MaskedIcon src="/icons/mac-svgrepo-com.svg" label="Mac logo" {...iconProps} />
    </HoverTooltip>
  );
};

export const IosLogo = (props: IconProps & { tooltip?: string }) => {
  const { tooltip = "iOS App", ...iconProps } = props;
  return (
    <HoverTooltip content={tooltip} side="bottom" className="!z-[9999]">
      <MaskedIcon src="/icons/ios-svgrepo-com.svg" label="iOS logo" {...iconProps} />
    </HoverTooltip>
  );
};

export const AndroidLogo = (props: IconProps & { tooltip?: string }) => {
  const { tooltip = "Android App", ...iconProps } = props;
  return (
    <HoverTooltip content={tooltip} side="bottom" className="!z-[9999]">
      <MaskedIcon src="/icons/android-svgrepo-com.svg" label="Android logo" {...iconProps} />
    </HoverTooltip>
  );
};

export const WindowsLogo = (props: IconProps & { tooltip?: string }) => {
  const { tooltip = "Windows Desktop", ...iconProps } = props;
  return (
    <HoverTooltip content={tooltip} side="bottom" className="!z-[9999]">
      <MaskedIcon src="/icons/windows-174-svgrepo-com.svg" label="Windows logo" {...iconProps} />
    </HoverTooltip>
  );
};

export const ChromeLogo = (props: IconProps & { tooltip?: string }) => {
  const { tooltip = "Browser Extension", ...iconProps } = props;
  return (
    <HoverTooltip content={tooltip} side="bottom" className="!z-[9999]">
      <MaskedIcon src="/icons/chrome-svgrepo-com.svg" label="Chrome logo" {...iconProps} />
    </HoverTooltip>
  );
};

export const VSCodeLogo = (props: React.ComponentProps<"svg">) => (
  <svg role="img" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" {...props}>
    <path d="M23.15 2.587 18.21.028a.562.562 0 0 0-.668.228L9.6 9.152 2.25 2.557A.563.563 0 0 0 1.5.5L.187 1.813a.563.563 0 0 0 0 .787l8.98 8.08-8.98 8.08a.563.563 0 0 0 0 .787l1.313 1.313a.563.563 0 0 0 .75 0l7.35-6.595 7.94 8.896a.563.563 0 0 0 .668.228l4.94-2.559a.563.563 0 0 0 .372-.508V3.095a.562.562 0 0 0-.372-.508Zm-5.85 7.197 4.2 3.216-4.2 3.216V9.784Z" />
  </svg>
);

export const AppleLogo = MacLogo;
