// 進擊娃娃：法利昂「水龍高壓水柱」：光環聚氣、冰晶爆發、碎散。圖集由 tools/falion-doll/build.py 產生。
(() => {
  const width = 336, height = 264, columns = 6, frameCount = 24;
  NPC_EFFECT_DATA[990930] = {
    attribute: 0,
    parts: [],
    directions: {
      'd0/idle': Array.from({length: frameCount}, (_, i) => [
        '../skill-effects/falion-ice-burst-v1.webp', -width / 2, -height / 2, width, height, 60,
        (i % columns) * width, Math.floor(i / columns) * height
      ])
    }
  };
})();
