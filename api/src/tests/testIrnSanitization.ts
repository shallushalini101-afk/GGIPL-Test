
function sanitizeForGst(str: string | null | undefined): string {
    if (!str) return "";
    return String(str)
        .replace(/[^\x20-\x7E]/g, " ") // Replace non-ASCII with space
        .replace(/\s+/g, " ")          // Collapse multiple spaces
        .trim();
}

const testCases = [
    { input: "Plot No: 4A, 5 & 62nd Phase, Peenya Industrial Area Bangalore \u2013 560058", expected: "Plot No: 4A, 5 & 62nd Phase, Peenya Industrial Area Bangalore 560058" },
    { input: "ABB India Ltd\u2014HQ", expected: "ABB India Ltd HQ" },
    { input: "John's 'Smart' Quotes", expected: "John's 'Smart' Quotes" },
    { input: "\u201cDouble Quotes\u201d", expected: '"Double Quotes"' }, // Wait, smart quotes are non-ASCII!
    { input: "Special \u00A9 Symbol", expected: "Special Symbol" },
    { input: "   Trim Space   ", expected: "Trim Space" },
    { input: null, expected: "" },
    { input: undefined, expected: "" }
];

// Note: Test 3 and 4 in my list above were actually using ASCII quotes in the "expected" field, 
// but if 'smart' quotes come in, they are non-ASCII and will be replaced by spaces now.

const revisedTestCases = [
    { input: "Bangalore \u2013 560058", expected: "Bangalore 560058" },
    { input: "\u201cSmart Quotes\u201d", expected: "Smart Quotes" },
    { input: "Special \u00A9 Symbol", expected: "Special Symbol" }
];

let allPassed = true;
revisedTestCases.forEach((tc, i) => {
    const result = sanitizeForGst(tc.input as any);
    if (result === tc.expected) {
        console.log(`Test Case ${i + 1}: PASSED`);
    } else {
        console.log(`Test Case ${i + 1}: FAILED (Expected: "${tc.expected}", Got: "${result}")`);
        allPassed = false;
    }
});

if (allPassed) {
    console.log("\nAll sanitization tests passed!");
} else {
    console.log("\nSome tests failed.");
    process.exit(1);
}
