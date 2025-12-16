import { GoogleGenAI } from "@google/genai";
import { MarkerItem, MarkerType } from "../types";
import { MARKER_CONFIG } from "../constants";

export const generateFacilityReport = async (markers: MarkerItem[], floorPlanName: string) => {
  if (!process.env.API_KEY) {
    throw new Error("API Key not found");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const markerSummary = markers.map(m => {
    return `- Type: ${MARKER_CONFIG[m.type].label}
    - Severity: ${m.severity}
    - Status: ${m.status}
    - Notes: ${m.description || "No specific notes provided"}
    - Location: (X: ${m.x.toFixed(1)}%, Y: ${m.y.toFixed(1)}%)`;
  }).join("\n");

  const prompt = `
    You are a professional Facility Manager assistant.
    Review the following list of incidents and equipment logged on the floor plan named "${floorPlanName}".
    
    Current Incidents Log:
    ${markerSummary}
    
    Please provide a structured report containing:
    1. A brief executive summary of the facility's current status.
    2. A prioritized list of maintenance actions required (focus on high severity and safety issues like fire hazards or leaks).
    3. Specific suggestions for long-term prevention (e.g., for pest control or water leaks).
    
    Format the output in clear Markdown.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text;
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw new Error("Failed to generate report.");
  }
};