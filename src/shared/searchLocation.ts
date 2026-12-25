// Location support is per endpoint. Never silently replace a user's country.
const claudeLocations = new Set(
  "AR AT AU BE BR CA CH CL CN DE DK ES FI FR GB HK ID IN IT JP KR MX MY NL NO NZ PH PL PT RU SA SE TR TW US ZA".split(
    " ",
  ),
);
export function supportsSearchLocation(model: string, country: string) {
  if (model === "gemini") return false;
  if (model === "claude") return claudeLocations.has(country);
  return model === "chat_gpt" || model === "perplexity";
}
