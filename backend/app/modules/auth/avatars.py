"""Cada nombre reconocido sugiere un grupo de avatares, sin registrar género."""

import re
import unicodedata
from collections.abc import Collection

MEN = tuple(range(1, 6))
WOMEN = tuple(range(6, 11))
ALL_AVATARS = MEN + WOMEN

FEMININE_NAMES = frozenset("""
    adriana alejandra alicia amanda ana andrea angela antonella beatriz blanca camila
    carla carmen carolina catalina cecilia claudia cristina daniela diana edith elena
    elisa elizabeth emilia erika esperanza estefania eugenia eva fabiana fernanda
    fiorella flor gabriela gloria graciela ines irene isabel ivonne jessica jimena
    josefina juana julia karen karina kiara laura leticia linda lorena lucia luisa
    luz magaly manuela marcela margarita maria mariana maribel marisol marta melanie
    melissa mercedes milagros monica natalia natzumi nicole noelia paola patricia
    paula pilar rachel raquel rebeca renata rosa roxana ruth sandra sara silvia
    sofia sonia susana tatiana teresa valentina vanessa veronica victoria violeta
    ximena yolanda
""".split())

MASCULINE_NAMES = frozenset("""
    adrian agustin alan alberto alejandro alfonso alfredo alonso alvaro andres angel
    antonio arturo benjamin brayan bruno carlos cesar christian cristian daniel david
    diego eduardo edgar elias emilio enrique erick ernesto esteban fabian felipe
    fernando francisco gabriel gerardo giancarlo gonzalo guillermo gustavo hector
    henry hugo ignacio ismael ivan jaime javier jesus joaquin jorge jose juan julio
    leonardo lorenzo lucas luis manuel marcelo marco marcos mario martin mateo matias
    mathias mauricio miguel nicolas oscar pablo pedro rafael ramon raul ricardo roberto
    rodrigo ruben salvador samuel santiago sebastian sergio tomas victor walter wilmer
""".split())


def avatar_options(full_name: str, roles: Collection[str]) -> tuple[int, ...]:
    if "DUENO" in roles:
        return WOMEN

    folded = unicodedata.normalize("NFKD", full_name.casefold())
    plain = "".join(char for char in folded if not unicodedata.combining(char))
    names = re.findall(r"[a-z]+", plain)
    first_name = names[0] if names else ""
    if first_name in FEMININE_NAMES:
        return WOMEN
    if first_name in MASCULINE_NAMES:
        return MEN
    return ALL_AVATARS
