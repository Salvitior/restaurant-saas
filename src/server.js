import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import multer from "multer";
import fs from "fs";
import OpenAI from "openai";

/*
 MULTI-RESTAURANT SaaS CORE
 --------------------------
 - Each restaurant isolated by restaurantId
 - Prepared for Supabase migration
 - Replace memory maps with SQL rows
 - Add JWT auth before production launch
*/

dotenv.config();

const app = express();
const upload = multer({ dest: "uploads/" });

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const restaurants = new Map();
const orders = new Map();

function ensureRestaurant(id) {
  if (!orders.has(id)) orders.set(id, []);
}

app.post("/api/restaurants", (req, res) => {
  const { restaurantId, name, theme, logo } = req.body;

  restaurants.set(restaurantId, {
    restaurantId,
    name,
    theme,
    logo,
    createdAt: new Date()
  });

  ensureRestaurant(restaurantId);

  res.json({ success: true });
});

app.get("/api/restaurants/:id", (req, res) => {
  res.json(restaurants.get(req.params.id) || null);
});

app.post("/api/restaurants/:id/menu/analyze", upload.single("menu"), async (req, res) => {
  try {
    const file = fs.readFileSync(req.file.path);

    const result = await openai.responses.create({
      model: "gpt-4.1-mini",
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: "Extract menu into JSON with category,name,description,price" },
          { type: "input_image", image_url: `data:image/jpeg;base64,${file.toString("base64")}` }
        ]
      }]
    });

    fs.unlinkSync(req.file.path);

    res.json({
      success: true,
      menu: result.output_text
    });

  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/restaurants/:id/orders", (req, res) => {
  ensureRestaurant(req.params.id);

  const order = {
    id: Date.now(),
    table: req.body.table,
    items: req.body.items,
    status: "new",
    createdAt: new Date()
  };

  orders.get(req.params.id).push(order);

  res.json(order);
});

app.get("/api/restaurants/:id/orders", (req, res) => {
  ensureRestaurant(req.params.id);
  res.json(orders.get(req.params.id));
});

app.patch("/api/restaurants/:id/orders/:orderId", (req, res) => {
  const restaurantOrders = orders.get(req.params.id) || [];
  const order = restaurantOrders.find(o => o.id == req.params.orderId);

  if (!order) return res.status(404).json({ error: "Order not found" });

  order.status = req.body.status;

  res.json(order);
});

app.listen(process.env.PORT || 3000);
