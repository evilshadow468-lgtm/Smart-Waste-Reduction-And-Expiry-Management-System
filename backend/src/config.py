from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Smart Food Waste Reduction API"
    api_prefix: str = "/api/v1"
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://localhost:5173",
        "https://127.0.0.1:5173",
    ]
    open_food_facts_base_url: str = "https://world.openfoodfacts.org/api/v2/product"

    use_db: bool = True
    mongo_uri: str = ""
    mongo_db_name: str = "smart_pantry"

    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")


settings = Settings()