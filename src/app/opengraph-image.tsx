import { ImageResponse } from "next/og";

export const alt = "Lazarus by CureSync: the house call is back";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          background: "#E6FDFF",
          color: "#272830",
        }}
      >
        <div style={{ fontSize: 32, color: "#01747E" }}>
          Lazarus by CureSync
        </div>
        <div style={{ fontSize: 80, fontWeight: 600, marginTop: 24 }}>
          The house call is back from the dead
        </div>
        <div style={{ fontSize: 32, marginTop: 32, color: "#6C7084" }}>
          Video consultations and a health record you own.
        </div>
      </div>
    ),
    size
  );
}
