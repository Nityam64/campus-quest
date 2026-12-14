import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  scenarios: {
    concurrent_100: {
      executor: "constant-vus",
      vus: 100,
      duration: "20s",
      startTime: "0s",
    },
    battle_burst_300: {
      executor: "constant-vus",
      vus: 300,
      duration: "20s",
      startTime: "25s",
    },
    peak_500: {
      executor: "constant-vus",
      vus: 500,
      duration: "20s",
      startTime: "50s",
    },
  },
  thresholds: {
    http_req_duration: ["p(95)<2000"],
    http_req_failed: ["rate<0.01"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:4000";

export function setup() {
  const loginRes = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: "student1@campus.edu", password: "password123" }),
    { headers: { "Content-Type": "application/json" } }
  );
  const token = loginRes.json("token");
  const battlesRes = http.get(`${BASE_URL}/api/battles`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const battleId = battlesRes.json("battles.0._id");
  return { token, battleId };
}

export default function (data) {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${data.token}`,
  };

  const problemId = `k6-${__VU}-${__ITER}`;
  const res = http.post(
    `${BASE_URL}/api/battles/${data.battleId}/submit`,
    JSON.stringify({ teamId: "campus-a", problemId, difficulty: "easy" }),
    { headers }
  );

  check(res, {
    "status is 201": (r) => r.status === 201,
  });

  sleep(0.5);
}
