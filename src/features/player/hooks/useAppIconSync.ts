import { useEffect } from "react";

function loadAppIconDataUrl(): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve("");
      ctx.drawImage(img, 0, 0, 512, 512);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => resolve("");
    img.src = "./icon.png";
  });
}

export function useAppIconSync() {
  useEffect(() => {
    let active = true;
    void loadAppIconDataUrl().then((dataUrl) => {
      if (!active || !dataUrl) return;
      if (window.linerElectron?.setAppIcon) {
        window.linerElectron.setAppIcon(dataUrl, { isDefault: true });
      }
      let favicon =
        document.querySelector<HTMLLinkElement>("link[rel~='icon']");
      if (!favicon) {
        favicon = document.createElement("link");
        favicon.rel = "icon";
        document.head.appendChild(favicon);
      }
      favicon.href = dataUrl;
    });
    return () => {
      active = false;
    };
  }, []);
}
