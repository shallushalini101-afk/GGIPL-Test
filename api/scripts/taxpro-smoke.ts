
import { taxProClient } from "../src/integrations/taxpro/taxproClient";
import fs from "fs";
import path from "path";

async function main() {
    console.log("=== TaxProGSP Smoke Test ===");

    try {
        // 1. Test Auth
        console.log("1. Testing Authentication...");
        // This calls getAuthToken() internally
        // We'll just call generateEinvoice which triggers auth

        // 2. Load Payload
        const payloadPath = path.join(__dirname, "sample-taxpro-payload.json");
        if (!fs.existsSync(payloadPath)) {
            throw new Error("Sample payload not found at " + payloadPath);
        }
        const payload = JSON.parse(fs.readFileSync(payloadPath, "utf-8"));

        // 3. Call Generate IRN
        console.log("2. Calling Generate IRN with sample payload...");
        const { response } = await taxProClient.generateEinvoice(payload);

        console.log("Response Status:", response.Status);
        if (response.Status === "1") {
            console.log("SUCCESS! IRN:", response.InfoDtls?.[0]?.Desc?.Irn);
            console.log("Ack No:", response.InfoDtls?.[0]?.Desc?.AckNo);
        } else {
            console.log("FAILED (Expected if creds are invalid/mock)");
            console.log("Error:", JSON.stringify(response.ErrorDetails, null, 2));
        }

    } catch (error: any) {
        console.error("Test Failed with Exception:");
        console.error(error.message);
        if (error.details) {
            console.error("Details:", JSON.stringify(error.details, null, 2));
        }
        process.exit(1);
    }
}

main();
