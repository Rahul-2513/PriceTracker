const KNOWN_BRANDS = [
    'apple', 'samsung', 'oneplus', 'xiaomi', 'redmi', 'realme', 'vivo', 'oppo',
    'google', 'pixel', 'nothing', 'motorola', 'sony', 'lg', 'dell', 'hp', 'lenovo',
    'asus', 'acer', 'nike', 'adidas', 'puma', 'boat', 'jbl', 'cetaphil', 'canon'
];

const KNOWN_COLORS = [
    'black', 'white', 'silver', 'gold', 'blue', 'red', 'green', 'yellow', 'purple',
    'pink', 'grey', 'gray', 'titanium', 'burgundy', 'midnight', 'starlight', 'graphite', 'orange'
];

/**
 * Configurable default matching weights (sum = 100%).
 */
export const DEFAULT_MATCH_WEIGHTS = {
    modelOrId: 0.35,
    titleSimilarity: 0.25,
    imageSimilarity: 0.20,
    brandAndSpecs: 0.15,
    category: 0.05,
};

/**
 * Extract normalized product attributes and variant traits from a title + metadata.
 */
export const normalizeProductAttributes = (title = '', metadata = {}) => {
    const raw = String(title || '').toLowerCase();
    const compact = raw.replace(/[^a-z0-9\s+.-]/g, ' ').replace(/\s+/g, ' ').trim();

    // Brand
    let brand = metadata?.brand ? String(metadata.brand).toLowerCase().trim() : null;
    if (!brand) {
        brand = KNOWN_BRANDS.find((b) => new RegExp(`\\b${b}\\b`, 'i').test(compact)) || null;
    }

    // Storage (e.g., 128gb, 256gb, 1tb)
    const storageMatch = compact.match(/\b(\d+\s*(?:gb|tb))\b/i);
    const storage = storageMatch ? storageMatch[1].replace(/\s+/g, '').toLowerCase() : null;

    // RAM (e.g., 8 gb ram)
    const ramMatch = compact.match(/\b(\d+\s*gb)\s*ram\b/i);
    const ram = ramMatch ? ramMatch[1].replace(/\s+/g, '').toLowerCase() : null;

    // Color
    const color = KNOWN_COLORS.find((c) => new RegExp(`\\b${c}\\b`, 'i').test(compact)) || null;

    // Model number / phone model (e.g. "iphone 17e", "iphone 18 pro", "nothing phone 4b", "wh-1000xm5")
    const iphoneMatch = compact.match(/iphone\s+(\d+[a-z]?)(?:\s+(pro\s+max|pro|plus|mini|air))?/i);
    const modelCodeMatch = compact.match(/\b([a-z]{2,4}-?\d{3,5}[a-z0-9]*)\b/i);
    const modelNumber = iphoneMatch
        ? iphoneMatch[0].replace(/\s+/g, ' ').trim()
        : modelCodeMatch
        ? modelCodeMatch[1].toLowerCase()
        : null;

    // Category hint
    let category = metadata?.category ? String(metadata.category).toLowerCase() : null;
    if (!category) {
        if (/\b(iphone|phone|mobile|smartphone|pixel|galaxy)\b/i.test(compact)) category = 'smartphone';
        else if (/\b(laptop|macbook|notebook|ultrabook)\b/i.test(compact)) category = 'laptop';
        else if (/\b(headphone|earbud|airpod|airdopes|speaker)\b/i.test(compact)) category = 'audio';
        else if (/\b(shoe|sneaker|jacket|shirt|jeans)\b/i.test(compact)) category = 'fashion';
        else if (/\b(tv|monitor|television)\b/i.test(compact)) category = 'display';
        else if (/\b(wash|cream|serum|cleanser|shampoo)\b/i.test(compact)) category = 'personal_care';
        else category = 'general';
    }

    const tokens = new Set(
        compact
            .split(' ')
            .filter((t) => t.length >= 2 && !['the', 'and', 'for', 'with', 'new'].includes(t))
    );

    return {
        brand,
        modelNumber,
        storage: storage === ram ? null : storage,
        ram,
        color,
        category,
        tokens,
        normalizedTitle: compact,
    };
};

const jaccardSimilarity = (setA, setB) => {
    if (!setA.size || !setB.size) return 0;
    let intersection = 0;
    for (const item of setA) {
        if (setB.has(item)) intersection++;
    }
    const union = setA.size + setB.size - intersection;
    return union > 0 ? intersection / union : 0;
};

/**
 * Score candidate product against source product with variant-conflict protection.
 */
export const evaluateProductMatch = (
    source,
    candidate,
    { imageSimilarity = null, weights = DEFAULT_MATCH_WEIGHTS } = {}
) => {
    const srcAttr = normalizeProductAttributes(source.title, source.metadata);
    const candAttr = normalizeProductAttributes(candidate.title, candidate.metadata);

    // Check explicit variant conflicts (storage / RAM / color)
    const conflicts = [];
    if (srcAttr.storage && candAttr.storage && srcAttr.storage !== candAttr.storage) {
        conflicts.push(`storage:${srcAttr.storage}!=${candAttr.storage}`);
    }
    if (srcAttr.ram && candAttr.ram && srcAttr.ram !== candAttr.ram) {
        conflicts.push(`ram:${srcAttr.ram}!=${candAttr.ram}`);
    }
    if (srcAttr.color && candAttr.color && srcAttr.color !== candAttr.color) {
        conflicts.push(`color:${srcAttr.color}!=${candAttr.color}`);
    }

    const modelScore =
        srcAttr.modelNumber && candAttr.modelNumber
            ? srcAttr.modelNumber === candAttr.modelNumber ? 1 : 0
            : (source.productId && candidate.productId && source.productId === candidate.productId ? 1 : 0);

    const titleScore = jaccardSimilarity(srcAttr.tokens, candAttr.tokens);
    const imgScore = typeof imageSimilarity === 'number' ? Math.max(0, Math.min(1, imageSimilarity / 100)) : titleScore;

    let brandSpecsScore = 0;
    if (srcAttr.brand && candAttr.brand && srcAttr.brand === candAttr.brand) brandSpecsScore += 0.5;
    if (srcAttr.storage && candAttr.storage && srcAttr.storage === candAttr.storage) brandSpecsScore += 0.25;
    if (srcAttr.color && candAttr.color && srcAttr.color === candAttr.color) brandSpecsScore += 0.25;

    const categoryScore = srcAttr.category === candAttr.category ? 1 : 0;

    const weighted =
        modelScore * weights.modelOrId +
        titleScore * weights.titleSimilarity +
        imgScore * weights.imageSimilarity +
        brandSpecsScore * weights.brandAndSpecs +
        categoryScore * weights.category;

    const confidence = Math.round(Math.min(100, weighted * 100) * 10) / 10;

    let classification;
    if (conflicts.length > 0) {
        classification = 'INCOMPATIBLE_VARIANT';
    } else if (modelScore === 1 && confidence >= 80) {
        classification = 'EXACT_MATCH';
    } else if (confidence >= 65) {
        classification = 'HIGH_CONFIDENCE_MATCH';
    } else {
        classification = 'SIMILAR_ALTERNATIVE';
    }

    return {
        confidence,
        classification,
        conflicts,
        sourceVariant: { storage: srcAttr.storage, ram: srcAttr.ram, color: srcAttr.color, modelNumber: srcAttr.modelNumber },
        candidateVariant: { storage: candAttr.storage, ram: candAttr.ram, color: candAttr.color, modelNumber: candAttr.modelNumber },
    };
};
