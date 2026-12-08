from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Smart Food Waste Reduction API"
    api_prefix: str = "/api/v1"
    use_db: bool = False  # Flip to True later when wiring MongoDB
    mongo_uri: str = ""
    mongo_db_name: str = "smart_pantry"
    open_food_facts_base_url: str = "https://world.openfoodfacts.org/api/v2/product"
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()