// xtreamProvider.js
// Modified to fetch Live TV + EPG only for your shortlisted categories
const fetch = require("node-fetch");

async function fetchData(addonInstance) {
  const { config } = addonInstance;
  const {
    xtreamUrl,
    xtreamUsername,
    xtreamPassword,
    xtreamUseM3U,
    xtreamOutput,
  } = config;

  if (!xtreamUrl || !xtreamUsername || !xtreamPassword) {
    throw new Error("Xtream credentials incomplete");
  }

  addonInstance.channels = [];
  addonInstance.movies = [];
  addonInstance.series = [];
  addonInstance.epgData = {};

  const allowedCategories = [
      "BENGALI | TV",
      "BENGALI | MOVIES 24/7",
      "SPORTS | CRICKET",
      "SPORTS | FOOTBALL",
      "SPORTS | ESPN+",
      "SPORTS | MLS",
      "SPORTS | RUGBY",
      "SPORTS | INDIA",
      "SPORTS | UK SPORTS",
      "SPORTS | UK MIX",
      "SPORTS | SKY UK 4K",
      "SPORTS | FOX AUSTRALIA",
      "SPORTS | DSTV SUPER FHD",
      "SPORTS | F1 MOTOGP",
      "SPORTS | GOLF",
      "SPORTS | TENNIS",
      "SPORTS | BEIN",
      "SPORTS | ARABIC",
      "SPORTS | SPORTS",
      "SPORTS | SPARK",
      "SPORTS | HUB SPORTS",
      "SPORTS | UEFA TV",
      "SPORTS | MAX",
      "SPORTS | PEACOCK",
      "SPORTS | PARAMOUNT",
      "SPORTS | FANATIZ",
      "SPORTS | MX (VIX)",
      "SPORTS | STAN SPORTS",
      "SPORTS | TSN +",
      "SPORTS | SN+",
      "SPORTS | CBC",
      "SPORTS | MLB",
      "SPORTS | UFC",
      "SPORTS | MILB",
      "SPORTS | WNBA",
      "SPORTS | TC +",
      "SPORTS | TTV",
      "SPORTS | NBA",
      "SPORTS | TRILLER TV",
      "SPORTS | UK (MAX)",
      "SPORTS | FLSP",
      "SPORTS | TDMAX+",
      "SPORTS | K+",
      "SPORTS | VICTORY+",
      "SPORTS | PDC",
      "FOR Adults"
  ].map((c) => c.toLowerCase().trim());

  if (xtreamUseM3U) {
    // M3U plus mode (Live TV only)
    const url =
      `${xtreamUrl}/get.php?username=${encodeURIComponent(xtreamUsername)}` +
      `&password=${encodeURIComponent(xtreamPassword)}` +
      `&type=m3u_plus` +
      (xtreamOutput ? `&output=${encodeURIComponent(xtreamOutput)}` : "");
    const resp = await fetch(url, {
      timeout: 30000,
      headers: { "User-Agent": "Stremio M3U/EPG Addon (xtreamProvider/m3u)" },
    });
    if (!resp.ok) throw new Error("Xtream M3U fetch failed");
    const text = await resp.text();
    const items = addonInstance.parseM3U(text);

    addonInstance.channels = items.filter(
      (i) =>
        i.type === "tv" &&
        allowedCategories.includes((i.category || "").toLowerCase().trim())
    );
    addonInstance.movies = [];
    addonInstance.series = [];
  } else {
    // JSON API mode (Live TV only - filtered to shortlisted categories)
    const base = `${xtreamUrl}/player_api.php?username=${encodeURIComponent(xtreamUsername)}&password=${encodeURIComponent(xtreamPassword)}`;
    const [liveResp, liveCatsResp] = await Promise.all([
      fetch(`${base}&action=get_live_streams`, { timeout: 30000 }),
      fetch(`${base}&action=get_live_categories`, { timeout: 20000 }).catch(
        () => null,
      ),
    ]);

    if (!liveResp.ok) throw new Error("Xtream live streams fetch failed");
    const live = await liveResp.json();

    let liveCatMap = {};
    try {
      if (liveCatsResp && liveCatsResp.ok) {
        const arr = await liveCatsResp.json();
        if (Array.isArray(arr)) {
          for (const c of arr) {
            if (c && c.category_id && c.category_name)
              liveCatMap[c.category_id] = c.category_name;
          }
        }
      }
    } catch {
      /* ignore */
    }

    addonInstance.channels = (Array.isArray(live) ? live : [])
      .map((s) => {
        const cat =
          liveCatMap[s.category_id] || s.category_name || s.category_id || "Live";
        return {
          id: `iptv_live_${s.stream_id}`,
          name: s.name,
          type: "tv",
          url: `${xtreamUrl}/live/${xtreamUsername}/${xtreamPassword}/${s.stream_id}.ts`,
          logo: s.stream_icon,
          category: cat,
          epg_channel_id: s.epg_channel_id,
          attributes: {
            "tvg-logo": s.stream_icon,
            "tvg-id": s.epg_channel_id,
            "group-title": cat,
          },
        };
      })
      .filter((ch) =>
        allowedCategories.includes((ch.category || "").toLowerCase().trim())
      );

    addonInstance.movies = [];
    addonInstance.series = [];
  }

  // EPG handling:
  if (config.enableEpg) {
    const customEpgUrl =
      config.epgUrl && typeof config.epgUrl === "string" && config.epgUrl.trim()
        ? config.epgUrl.trim()
        : null;
    const epgSource = customEpgUrl
      ? customEpgUrl
      : `${xtreamUrl}/xmltv.php?username=${encodeURIComponent(xtreamUsername)}&password=${encodeURIComponent(xtreamPassword)}`;

    try {
      const epgResp = await fetch(epgSource, { timeout: 45000 });
      if (epgResp.ok) {
        const epgContent = await epgResp.text();
        addonInstance.epgData = await addonInstance.parseEPG(epgContent);
      }
    } catch {
      // Ignore EPG errors
    }
  }
}

async function fetchSeriesInfo(addonInstance, seriesId) {
  return { videos: [] };
}

function cryptoHash(text) {
  return require("crypto")
    .createHash("md5")
    .update(text)
    .digest("hex")
    .slice(0, 12);
}

module.exports = {
  fetchData,
  fetchSeriesInfo,
};
