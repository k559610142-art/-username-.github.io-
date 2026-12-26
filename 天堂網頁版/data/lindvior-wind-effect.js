// 進擊娃娃：林德拜爾「風龍爆裂颶風」：聚風、颶風旋轉爆發、散去。圖集由 tools/lindvior-doll/build.py 產生。
(() => {
  const width = 336, height = 264, columns = 6, frameCount = 24;
  NPC_EFFECT_DATA[990931] = {
    attribute: 0,
    parts: [],
    directions: {
      'd0/idle': Array.from({length: frameCount}, (_, i) => [
        '../skill-effects/lindvior-wind-burst-v1.webp', -width / 2, -height / 2, width, height, 60,
        (i % columns) * width, Math.floor(i / columns) * height
      ])
    }
  };
})();
