export type Provider = "openai" | "gemini";

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export async function askAI(args: {
  provider: Provider;
  apiKey: string;
  model: string;
  history: ChatTurn[];
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<string> {
  const { provider, apiKey, model, history, imageBase64, imageMimeType = "image/jpeg" } = args;
  if (!apiKey.trim()) throw new Error("ابتدا کلید API را در تنظیمات وارد کن.");

  if (provider === "openai") {
    const input = history.map((turn, index) => {
      if (turn.role === "user" && index === history.length - 1 && imageBase64) {
        return {
          role: "user",
          content: [
            { type: "input_text", text: turn.content },
            { type: "input_image", image_url: `data:${imageMimeType};base64,${imageBase64}` }
          ]
        };
      }
      return { role: turn.role, content: turn.content };
    });

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: model || "gpt-6.2-sol", input })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error?.message || `OpenAI error: ${response.status}`);
    const output = (data.output || [])
      .flatMap((item: any) => item.content || [])
      .filter((part: any) => part.type === "output_text")
      .map((part: any) => part.text)
      .join("\n");
    if (!output) throw new Error("پاسخ متنی از OpenAI دریافت نشد.");
    return output;
  }

  const contents = history.map((turn, index) => ({
    role: turn.role === "assistant" ? "model" : "user",
    parts: [
      { text: turn.content },
      ...(turn.role === "user" && index === history.length - 1 && imageBase64
        ? [{ inlineData: { mimeType: imageMimeType, data: imageBase64 } }]
        : [])
    ]
  }));
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model || "gemini-3.8-flash")}:generateContent`,
    {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ contents })
    }
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message || `Gemini error: ${response.status}`);
  const answer = (data.candidates?.[0]?.content?.parts || [])
    .map((part: any) => part.text || "")
    .join("");
  if (!answer) throw new Error("پاسخ متنی از Gemini دریافت نشد.");
  return answer;
}