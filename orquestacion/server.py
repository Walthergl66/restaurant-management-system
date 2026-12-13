import asyncio

from config import ConfigError, cargar_config
from operaciones import main

if __name__ == '__main__':
    try:
        config = cargar_config()
    except ConfigError as error:
        print(error)
        raise SystemExit(1)
    try:
        asyncio.run(main(config))
    except KeyboardInterrupt:
        pass
