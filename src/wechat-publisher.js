/* WeChat Official Account Direct Draft Publisher (公众号草稿箱一键直推引擎)
   Supports BOTH:
   1. 公众号贴图号 / 图片消息 (article_type: "newspic", up to 20 PNG cards + plain caption)
   2. 公众号长图文草稿 (article_type: "news", inline-styled HTML + 2.35:1 cover PNG)
   Uses SiYuan's built-in /api/network/forwardProxy (with payloadEncoding: "base64" for binary PNG multipart uploads) — zero CORS, zero external backend! */

export function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (typeof Buffer !== "undefined") {
    return Buffer.from(arr).toString("base64");
  }
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) {
    bin += String.fromCharCode.apply(null, arr.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function buildMultipartPngPayload(pngBytes, filename = "card.png", boundary = "") {
  const bnd = boundary || `----SiYuanWeChatBoundary${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const enc = new TextEncoder();
  const safeName = String(filename || "card.png").replace(/["\r\n\\]/g, "_");
  const head = enc.encode(
    `--${bnd}\r\n` +
      `Content-Disposition: form-data; name="media"; filename="${safeName}"\r\n` +
      `Content-Type: image/png\r\n\r\n`
  );
  const tail = enc.encode(`\r\n--${bnd}--\r\n`);
  const data = pngBytes instanceof Uint8Array ? pngBytes : new Uint8Array(pngBytes);

  const combined = new Uint8Array(head.length + data.length + tail.length);
  combined.set(head, 0);
  combined.set(data, head.length);
  combined.set(tail, head.length + data.length);

  return {
    boundary: bnd,
    contentType: `multipart/form-data; boundary=${bnd}`,
    bytes: combined,
    base64: bytesToBase64(combined),
  };
}

export function formatWeChatApiError(errcode, errmsg = "") {
  const code = Number(errcode || 0);
  const msg = String(errmsg || "");
  if (code === 40164) {
    const ipM = msg.match(/invalid ip\s+([0-9a-fA-F.:]+)/i);
    const ip = ipM ? ipM[1] : "";
    return {
      code,
      ip,
      text: ip
        ? `当前外网 IP（${ip}）尚未加入公众号白名单。请登录 mp.weixin.qq.com → 设置与开发 → 基本配置 → IP 白名单，把 ${ip} 填进去后重试。`
        : `当前 IP 尚未加入公众号白名单（40164），请在公众号后台「设置与开发 → 基本配置 → IP 白名单」添加本机公网 IP。`,
    };
  }
  if (code === 40001 || code === 40013) {
    return { code, ip: "", text: `AppID 无效或校验失败（${code}），请核对公众号后台「基本配置」里的开发者 ID。` };
  }
  if (code === 40125) {
    return { code, ip: "", text: `AppSecret 不正确（40125），请核对或重新生成开发者密码。` };
  }
  if (code === 48001) {
    return { code, ip: "", text: `当前公众号暂无该接口权限（48001，个人未认证订阅号部分高级接口可能受限，建议确认已开通草稿箱/素材权限或使用「一键打包/复制富文本」）。` };
  }
  return { code, ip: "", text: `微信接口返回错误 (${code || "unknown"})：${msg || "请检查网络与配置"}` };
}

export function buildNewspicDraftPayload({ title, author = "YING", content = "", mediaIds = [] }) {
  // WeChat newspic title hard limit: <= 32 chars
  const cleanTitle = String(title || "图文分享").replace(/[【】]/g, "").trim().slice(0, 32) || "图文分享";
  const cleanContent = String(content || "").trim().slice(0, 1000);
  return {
    articles: [
      {
        article_type: "newspic",
        title: cleanTitle,
        author: String(author || "YING").slice(0, 16),
        content: cleanContent,
        image_info: {
          image_list: mediaIds.slice(0, 20).map((id) => ({ image_media_id: id })),
        },
        need_open_comment: 1,
      },
    ],
  };
}

export function buildNewsArticleDraftPayload({ title, author = "YING", digest = "", htmlContent = "", thumbMediaId = "" }) {
  const cleanTitle = String(title || "原创长文").replace(/[【】]/g, "").trim().slice(0, 64) || "原创长文";
  const cleanDigest = String(digest || "").trim().slice(0, 120);
  return {
    articles: [
      {
        article_type: "news",
        title: cleanTitle,
        author: String(author || "YING").slice(0, 16),
        digest: cleanDigest,
        content: htmlContent,
        thumb_media_id: thumbMediaId,
        need_open_comment: 1,
      },
    ],
  };
}

export class WeChatPublisher {
  constructor(bridge, store) {
    this.bridge = bridge;
    this.store = store;
    this._tokenCache = { key: "", token: "", expiresAt: 0 };
  }

  getConfig() {
    const wx = this.store.state.creator?.wechatApi || {};
    return {
      appId: String(wx.appId || "").trim(),
      appSecret: String(wx.appSecret || "").trim(),
    };
  }

  isConfigured() {
    const { appId, appSecret } = this.getConfig();
    return Boolean(appId && appSecret);
  }

  async forwardRequest({ url, method = "POST", contentType = "application/json", payload = null, payloadEncoding = "", timeout = 20000 }) {
    if (!this.bridge?.isSiYuan) {
      throw new Error("当前为离线预览模式，请在思源笔记桌面端内使用公众号一键直推。");
    }
    const reqBody = {
      url,
      method,
      timeout,
      contentType,
      headers: [],
      responseEncoding: "text",
      payload: payloadEncoding === "base64"
        ? String(payload || "")
        : typeof payload === "string"
        ? payload
        : JSON.stringify(payload ?? {}),
    };
    if (payloadEncoding) {
      reqBody.payloadEncoding = payloadEncoding;
    }
    const res = await this.bridge.post("/api/network/forwardProxy", reqBody);
    const status = res?.data?.status;
    const rawBody = res?.data?.body;
    if (!status || status >= 400) {
      throw new Error(`微信接口请求失败 (HTTP ${status || "无响应"})`);
    }
    try {
      return typeof rawBody === "string" ? JSON.parse(rawBody) : rawBody;
    } catch {
      throw new Error(`微信接口返回格式异常：${String(rawBody || "").slice(0, 120)}`);
    }
  }

  async getAccessToken(appIdOverride = "", appSecretOverride = "") {
    const cfg = this.getConfig();
    const appId = (appIdOverride || cfg.appId).trim();
    const appSecret = (appSecretOverride || cfg.appSecret).trim();
    if (!appId || !appSecret) {
      throw new Error("请先在「公众号后台配置」填写 AppID 与 AppSecret");
    }

    const cacheKey = `${appId}:${appSecret.slice(-6)}`;
    if (this._tokenCache.key === cacheKey && this._tokenCache.token && Date.now() < this._tokenCache.expiresAt) {
      return this._tokenCache.token;
    }

    // Use WeChat's stable_token endpoint (does not invalidate other running services!)
    const json = await this.forwardRequest({
      url: "https://api.weixin.qq.com/cgi-bin/stable_token",
      method: "POST",
      contentType: "application/json",
      payload: {
        grant_type: "client_credential",
        appid: appId,
        secret: appSecret,
        force_refresh: false,
      },
    });

    if (json?.errcode) {
      const formatted = formatWeChatApiError(json.errcode, json.errmsg);
      const err = new Error(formatted.text);
      err.wxError = formatted;
      throw err;
    }
    if (!json?.access_token) {
      throw new Error("未能获取到微信 access_token，请检查 AppID 与 AppSecret");
    }

    this._tokenCache = {
      key: cacheKey,
      token: json.access_token,
      expiresAt: Date.now() + Math.max(300, (Number(json.expires_in) || 7200) - 300) * 1000,
    };
    return json.access_token;
  }

  async testConnection(appId = "", appSecret = "") {
    try {
      await this.getAccessToken(appId, appSecret);
      return { ok: true, ip: "", message: "公众号接口连接成功 ✓ 已就绪，可直接推送草稿箱！" };
    } catch (err) {
      return {
        ok: false,
        ip: err?.wxError?.ip || "",
        message: err?.message || "连接失败",
      };
    }
  }

  async uploadPermanentImage(token, pngBytes, filename = "card.png") {
    const mp = buildMultipartPngPayload(pngBytes, filename);
    const json = await this.forwardRequest({
      url: `https://api.weixin.qq.com/cgi-bin/material/add_material?access_token=${encodeURIComponent(token)}&type=image`,
      method: "POST",
      contentType: mp.contentType,
      payloadEncoding: "base64",
      payload: mp.base64,
      timeout: 30000,
    });
    if (json?.errcode) {
      const formatted = formatWeChatApiError(json.errcode, json.errmsg);
      throw new Error(`上传图片 ${filename} 失败：${formatted.text}`);
    }
    if (!json?.media_id) {
      throw new Error(`上传图片 ${filename} 未返回 media_id`);
    }
    return { mediaId: json.media_id, url: json.url || "" };
  }

  async pushNewspicDraft({ title, author = "YING", content = "", cardPngList = [], onProgress } = {}) {
    if (!cardPngList.length) throw new Error("没有可上传的贴图卡片");
    if (onProgress) onProgress("正在连接公众号获取令牌...");
    const token = await this.getAccessToken();

    const limited = cardPngList.slice(0, 20);
    const mediaIds = [];
    for (let i = 0; i < limited.length; i++) {
      if (onProgress) onProgress(`正在上传贴图 ${i + 1} / ${limited.length}...`);
      const uploaded = await this.uploadPermanentImage(token, limited[i].bytes, limited[i].name || `card_${i + 1}.png`);
      mediaIds.push(uploaded.mediaId);
    }

    if (onProgress) onProgress("正在写入公众号「贴图 / 图片消息」草稿箱...");
    const draftPayload = buildNewspicDraftPayload({ title, author, content, mediaIds });
    const json = await this.forwardRequest({
      url: `https://api.weixin.qq.com/cgi-bin/draft/add?access_token=${encodeURIComponent(token)}`,
      method: "POST",
      contentType: "application/json",
      payload: draftPayload,
      timeout: 25000,
    });
    if (json?.errcode) {
      const formatted = formatWeChatApiError(json.errcode, json.errmsg);
      throw new Error(`创建贴图草稿失败：${formatted.text}`);
    }
    return { mediaId: json?.media_id || "", imageCount: mediaIds.length };
  }

  async pushNewsArticleDraft({ title, author = "YING", digest = "", htmlContent = "", coverPngBytes, onProgress } = {}) {
    if (!coverPngBytes) throw new Error("缺少公众号封面图片");
    if (onProgress) onProgress("正在连接公众号获取令牌...");
    const token = await this.getAccessToken();

    if (onProgress) onProgress("正在上传公众号封面图...");
    const cover = await this.uploadPermanentImage(token, coverPngBytes, "wechat_cover.png");

    if (onProgress) onProgress("正在写入公众号「长图文」草稿箱...");
    const draftPayload = buildNewsArticleDraftPayload({
      title,
      author,
      digest,
      htmlContent,
      thumbMediaId: cover.mediaId,
    });
    const json = await this.forwardRequest({
      url: `https://api.weixin.qq.com/cgi-bin/draft/add?access_token=${encodeURIComponent(token)}`,
      method: "POST",
      contentType: "application/json",
      payload: draftPayload,
      timeout: 25000,
    });
    if (json?.errcode) {
      const formatted = formatWeChatApiError(json.errcode, json.errmsg);
      throw new Error(`创建长图文草稿失败：${formatted.text}`);
    }
    return { mediaId: json?.media_id || "", thumbMediaId: cover.mediaId };
  }
}
