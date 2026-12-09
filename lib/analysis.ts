export type Brand = {
  id: string;
  name: string;
  aliases: string[];
  is_target: boolean;
  active: boolean;
};
export type Mention = {
  brand_id: string;
  position: number;
  first_offset: number;
};

export function detectMentions(content: string, brands: Brand[]): Mention[] {
  const found = brands.flatMap((brand) => {
    const terms = [brand.name, ...(brand.aliases || [])].filter(Boolean);
    let first = Infinity;
    for (const term of terms) {
      const escaped = term.replace(/[|\\{}()[\]^$+*?.]/g, "\\$&");
      const expression = new RegExp(
        `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`,
        "iu",
      );
      const match = expression.exec(content);
      if (match && match.index < first) first = match.index;
    }
    return Number.isFinite(first)
      ? [{ brand_id: brand.id, first_offset: first }]
      : [];
  });
  found.sort((a, b) => a.first_offset - b.first_offset);
  return found.map((item, index) => ({ ...item, position: index + 1 }));
}

export function summarize(
  brands: Brand[],
  responses: { id: string; model_id: string; status: string }[],
  mentions: { response_id: string; brand_id: string; position: number }[],
) {
  const valid = responses.filter((response) => response.status === "ok");
  const count = valid.length;
  const mentionCount = mentions.length;
  const byBrand = brands
    .map((brand) => {
      const own = mentions.filter((mention) => mention.brand_id === brand.id);
      return {
        id: brand.id,
        name: brand.name,
        is_target: brand.is_target,
        mentions: own.length,
        visibility: count ? own.length / count : 0,
        share_of_voice: mentionCount ? own.length / mentionCount : 0,
        first_mention_rate: count
          ? own.filter((mention) => mention.position === 1).length / count
          : 0,
        average_position: own.length
          ? own.reduce((sum, mention) => sum + mention.position, 0) / own.length
          : null,
      };
    })
    .sort((a, b) => b.visibility - a.visibility);
  const target = brands.find((brand) => brand.is_target);
  const byModel = [
    ...new Set(responses.map((response) => response.model_id)),
  ].map((model) => {
    const modelResponses = valid.filter(
      (response) => response.model_id === model,
    );
    const own = mentions.filter(
      (mention) =>
        mention.brand_id === target?.id &&
        modelResponses.some((response) => response.id === mention.response_id),
    );
    return {
      model,
      valid: modelResponses.length,
      visibility: modelResponses.length
        ? own.length / modelResponses.length
        : 0,
    };
  });
  return {
    valid: count,
    failed: responses.length - count,
    brands: byBrand,
    models: byModel,
  };
}
