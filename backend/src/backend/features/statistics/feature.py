from dishka import Provider, Scope, provide
from fastapi_canon import Feature

from .application import StatisticsQuery
from .presentation.router import router


class StatisticsProvider(Provider):
    scope = Scope.REQUEST
    query = provide(StatisticsQuery)


feature = Feature(name="statistics", providers=[StatisticsProvider], routers=[router])
