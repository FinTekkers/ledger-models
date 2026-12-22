Overview
============

This project contains protobuf models of financial objects & request/response formats for APIs; as well as Python specific bindings and 
wrappers to make Python development more streamlined.

See the Readme.md on https://github.com/FinTekkers/ledger-models/ for general information

Installing from pypi
============

.. code-block:: bash

    pip3 install fintekkers_ledger_models

Installing locally
============

This will build and install the package locally. Note the version is set to 0.0.0. If you have the production installation already installed 
you can use a virtualenv or uninstall before installing this

.. code-block:: bash

    ./build_pip_package.sh

Testing
=====

.. code-block:: bash

    >>> pytest

Testing in VSCode. In your .vscode folder open the launch.json and add the below. Note the intellisense may say request="test" is not valid, but it is!

Install the python extension and set pytest as your test runner.

.. code-block:: json

{
    "version": "0.2.0",
    "configurations": [
        
        {
            "name": "Python: Current File",
            "type": "python",
            "request": "test",
            "program": "${file}",
            "console": "integratedTerminal",
            "justMyCode": false
        }
    ]
}

API key
=======

The broker needs an API key for the calls the /free pages make (LM-637). Export it as
``FINTEKKERS_API_KEY``; every service wrapper then sends it as ``x-api-key`` metadata on each call.
With it unset (or empty) no key header is sent, as before. Never hard-code the key. It is read once
per process, when the first service is built: after changing it, restart the process.

.. code-block:: python

    # export FINTEKKERS_API_KEY=...  and BROKER_HOST=<broker host:port>
    from datetime import datetime

    from google.protobuf.wrappers_pb2 import StringValue

    from fintekkers.models.position.field_pb2 import FieldProto
    from fintekkers.models.position.position_pb2 import PositionViewProto
    from fintekkers.wrappers.requests.portfolio import QueryPortfolioRequest
    from fintekkers.wrappers.services.portfolio import PortfolioService
    from fintekkers.wrappers.services.position import PositionService

    query = QueryPortfolioRequest.create_query_request(
        {FieldProto.PORTFOLIO_NAME: StringValue(value="Federal Reserve SOMA Holdings")})
    portfolio = next(PortfolioService().search(query))

    positions = list(PositionService().search(portfolio, PositionViewProto.DEFAULT_VIEW, datetime.now()))
    for position in positions:
        print(position)

Security metrics
================

Shares outstanding, NAV per share and total net assets by date (LM-485). The helpers hang off any
``Security`` you already hold and need no setup: the address comes from the service config as
``Service.SECURITY_METRIC``, which shares the price service's variables and port (``BROKER_HOST``,
then ``PRICE_SERVICE_HOST`` / ``PRICE_SERVICE_PORT``, then ``API_URL``, then ``localhost:8083``). A missing point is ``None``, never 0. See
``docs/adr/security_metric_series.md``.

.. code-block:: python

    from datetime import date

    from fintekkers.wrappers.models.security.security_metric import SHARES_OUTSTANDING
    from fintekkers.wrappers.services.security_metric import SecurityMetricService

    # `security` is any Security you already hold, e.g. from SecurityService.
    latest = security.get_metric(SHARES_OUTSTANDING, on=date(2026, 11, 23))  # a Monday
    print(latest.value, latest.date, latest.age_days)  # Friday's point, 3 days old
    friday = security.shares_outstanding(on=date(2026, 11, 20))  # None if no point, never 0

    service = SecurityMetricService()  # address from the service config
    by_uuid = service.get(SHARES_OUTSTANDING, [security.get_id(), other_uuid], on=date(2026, 11, 23))

    history = security.shares_outstanding_history(date(2026, 11, 1), date(2026, 11, 23))
    print(history.latest, history.to_dict())  # history.to_pandas() if pandas is installed

    as_of = service.record(SHARES_OUTSTANDING, security.get_id(), {date(2026, 11, 23): 15211000000})

Developer Notes
=====

*build_generate_init_files.py* is used to generate __init__.py files. The python auto-generated code for protobufs
do not do this, and not all versions of Python support implicit modules.

*build_pip_package.sh* will build and install ledger_models_python to your local machine with version 0.0.0. Use this 
for local testing.

*fintekkers/py.typed* this is added to the distribution as an indicator that the pyi files exist and can be used to provide type hints

*MANIFEST.in* used by the sdist build to include files. (This was easier than using the setup.py)

*requirements.txt* Dependent packages (not guaranteed to be up to date at the moment)

*setup.py* The configuration to build. Run as `python setup.py sdist bdist_wheel`

*setup.cfg* Might be worth getting rid of this?

*clean_pycache.sh* Removes all __pycache__ entries. Occasionally you'll hit some error where a file is cached and out of date. 

*pyproject.toml* This was added so that running pytest without any parameters or PYTHONPATH arguments would work

*pvenv.cfg* Configuration for venv