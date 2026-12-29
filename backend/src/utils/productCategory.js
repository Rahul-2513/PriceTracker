export const PRODUCT_CATEGORIES = [
    'Mobiles & Smartphones',
    'Electronics & Gadgets',
    'Computers & Laptops',
    'Fashion & Accessories',
    'Beauty & Personal Care',
    'Home & Kitchen',
    'Grocery & Essentials',
    'General',
];

const CATEGORY_RULES = [
    {
        category: 'Mobiles & Smartphones',
        keywords: [
            'iphone', 'smartphone', 'mobile', 'android phone', 'nothing phone',
            'galaxy s', 'galaxy a', 'galaxy m', 'galaxy z', 'oneplus', 'redmi',
            'poco', 'realme', 'pixel ', 'iqoo', 'vivo ', 'oppo ', 'motorola',
            'moto g', 'moto edge', 'xiaomi', 'mi phone', '5g phone', 'cell phone',
            'ram)', 'gb rom',
        ],
    },
    {
        category: 'Computers & Laptops',
        keywords: [
            'laptop', 'macbook', 'notebook', 'chromebook', 'ultrabook', 'thinkpad',
            'ideapad', 'desktop', 'pc tower', 'monitor', 'keyboard', 'gaming mouse',
            'wireless mouse', 'ssd', 'hdd', 'nvme', 'ram ddr', 'motherboard',
            'graphics card', 'gpu', 'router', 'wifi ', 'printer', 'webcam', 'tablet',
            'ipad',
        ],
    },
    {
        category: 'Electronics & Gadgets',
        keywords: [
            'headphone', 'earphone', 'earbud', 'airpod', 'tws', 'bluetooth speaker',
            'soundbar', 'smartwatch', 'smart watch', 'fitness band', 'camera',
            'dslr', 'power bank', 'charger', 'adapter', 'usb cable', 'television',
            'smart tv', 'led tv', 'oled tv', 'projector', 'console', 'playstation',
            'ps5', 'xbox', 'nintendo', 'drone', 'trimmer', 'shaver',
        ],
    },
    {
        category: 'Beauty & Personal Care',
        keywords: [
            'cetaphil', 'face wash', 'cleanser', 'moisturizer', 'moisturiser',
            'serum', 'sunscreen', 'spf ', 'shampoo', 'conditioner', 'lotion',
            'body wash', 'soap', 'perfume', 'deodorant', 'cologne', 'lipstick',
            'foundation', 'concealer', 'mascara', 'eyeliner', 'skincare', 'skin care',
            'hair oil', 'hair care', 'cream', 'toner', 'scrub', 'lip balm',
            'toothpaste', 'toothbrush', 'face mask', 'makeup',
        ],
    },
    {
        category: 'Fashion & Accessories',
        keywords: [
            't-shirt', 'tshirt', 'shirt', 'jeans', 'trouser', 'pants', 'jacket',
            'hoodie', 'sweater', 'kurta', 'saree', 'dress', 'shoes', 'sneaker',
            'sandal', 'slipper', 'boot', 'watch', 'sunglass', 'wallet', 'belt',
            'handbag', 'backpack', 'luggage', 'suitcase', 'cap ', 'jewellery',
            'necklace', 'bracelet', 'ring ', 'earring', 'apparel', 'clothing',
        ],
    },
    {
        category: 'Home & Kitchen',
        keywords: [
            'mixer', 'grinder', 'blender', 'microwave', 'oven', 'air fryer',
            'toaster', 'kettle', 'coffee maker', 'cooker', 'pan ', 'cookware',
            'bottle', 'flask', 'tiffin', 'lunch box', 'bedsheet', 'pillow',
            'curtain', 'lamp', 'fan ', 'air cooler', 'air conditioner', 'ac ',
            'refrigerator', 'fridge', 'washing machine', 'vacuum', 'iron ',
            'furniture', 'chair', 'table', 'sofa', 'mattress', 'decor',
        ],
    },
    {
        category: 'Grocery & Essentials',
        keywords: [
            'rice', 'atta', 'flour', 'dal ', 'lentil', 'cooking oil', 'olive oil',
            'ghee', 'sugar', 'salt', 'tea ', 'coffee', 'spice', 'masala', 'biscuit',
            'cookie', 'chocolate', 'snack', 'chips', 'noodle', 'pasta', 'cereal',
            'oats', 'honey', 'jam', 'peanut butter', 'milk', 'grocery', 'detergent',
            'dishwash', 'cleaner', 'tissue', 'mtr ', 'protein powder', 'whey',
        ],
    },
];

/**
 * Automatically classify a product into one of the standard categories
 * using its title, description, brand, and marketplace metadata.
 */
export const classifyProductCategory = (product) => {
    if (!product || typeof product !== 'object') return 'General';

    const meta = product.metadata && typeof product.metadata === 'object' ? product.metadata : {};
    const text = [
        product.title,
        meta.description,
        meta.brand,
        meta.categoryHint,
        meta.marketplaceCategory,
        typeof meta.category === 'string' && meta.category !== 'General' ? meta.category : '',
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

    if (!text) return 'General';

    for (const rule of CATEGORY_RULES) {
        if (rule.keywords.some((kw) => text.includes(kw))) {
            return rule.category;
        }
    }

    return 'General';
};

/**
 * Resolve a product's effective category, honoring an explicit manual override if valid.
 */
export const resolveProductCategory = (product) => {
    const manual = product?.metadata?.category;
    if (typeof manual === 'string' && PRODUCT_CATEGORIES.includes(manual)) {
        if (manual !== 'General') return manual;
        if (product?.metadata?.categoryManual === true) return 'General';
    }
    return classifyProductCategory(product);
};
